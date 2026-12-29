import { defineStore } from "pinia";
import { ref, computed } from "vue";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import type { User } from "firebase/auth";
import { auth, configured, emulator } from "../lib/firebase";
import { ApiError } from "../lib/api";
import { api, onStoreClosed, setStoreId } from "../data/client";
import { createAuthMethods, authErrorText } from "../lib/auth-methods";
import type { Membership } from "../domain/types";
import type {
  RegistrationInput,
  SignupRequest,
  Subscription,
} from "../domain/subscriptions";
import {
  getApplication,
  isPlatformAdmin,
  submitApplication,
  toSubscription,
  validateRegistration,
} from "../data/subscriptions";
import type { ApiSubscription } from "../data/subscriptions";
interface ApiStore {
  store_id: string;
  store_name: string;
  role: "owner" | "cashier" | "staff";
  subscription: ApiSubscription;
}
/** Akun yang belum terhubung ke toko bukan galat: ia masih mendaftar. */
async function listStores() {
  try {
    return await api.get<ApiStore[]>("/stores");
  } catch (error) {
    if (error instanceof ApiError && error.code === "USER_NOT_REGISTERED")
      return [];
    throw error;
  }
}
export const useSession = defineStore("session", () => {
  const user = ref<User | null>(null),
    member = ref<Membership | null>(null),
    loading = ref(true),
    error = ref(""),
    redirectError = ref(""),
    online = ref(navigator.onLine);
  const platformAdmin = ref(false),
    activeStoreId = ref(""),
    storeName = ref(""),
    application = ref<SignupRequest | null>(null),
    subscription = ref<Subscription | null>(null);
  const accessState = ref<
    | "active"
    | "inactive"
    | "pending"
    | "rejected"
    | "expired"
    | "unassigned"
    | "error"
  >("unassigned");
  const clock = ref(Date.now());
  const accessValid = computed(
    () =>
      !!member.value &&
      subscription.value?.status === "active" &&
      (!subscription.value.expiresAt ||
        subscription.value.expiresAt.toMillis() > clock.value),
  );
  const owner = computed(
    () => accessValid.value && member.value?.role === "owner",
  );
  window.addEventListener("online", () => {
    online.value = true;
  });
  window.addEventListener("offline", () => {
    online.value = false;
  });
  setInterval(() => {
    clock.value = Date.now();
    if (member.value && !accessValid.value) {
      member.value = null;
      accessState.value = "expired";
    }
  }, 15000);
  let revision = 0,
    resolveReady: () => void;
  const ready = new Promise<void>((r) => {
    resolveReady = r;
  });
  async function refresh() {
    const version = ++revision,
      u = auth.currentUser;
    user.value = u;
    loading.value = true;
    member.value = null;
    error.value = "";
    platformAdmin.value = false;
    application.value = null;
    subscription.value = null;
    accessState.value = "unassigned";
    try {
      setStoreId("");
      activeStoreId.value = storeName.value = "";
      if (!u) return;
      const [stores, admin, request] = await Promise.all([
        listStores(),
        isPlatformAdmin(),
        getApplication(),
      ]);
      if (version !== revision) return;
      platformAdmin.value = admin;
      application.value = request;
      const store =
        stores.find((row) => row.subscription.access === "active") || stores[0];
      if (store) {
        setStoreId(store.store_id);
        activeStoreId.value = store.store_id;
        storeName.value = store.store_name;
        subscription.value = toSubscription(store.subscription);
        clock.value = Date.now();
        if (store.subscription.access === "active") {
          member.value = {
            role: store.role === "owner" ? "owner" : "kasir",
            name:
              request?.name || u.displayName || u.email?.split("@")[0] || "",
            active: true,
          };
          accessState.value = "active";
        } else accessState.value = "expired";
      } else if (request?.status === "pending" || request?.status === "rejected")
        accessState.value = request.status;
      // Permohonan sudah disetujui, tetapi akunnya tidak lagi punya toko.
      else if (request) accessState.value = "inactive";
    } catch (cause) {
      console.error("Akses belum bisa diperiksa:", cause);
      if (version === revision) {
        error.value =
          "Tidak dapat memeriksa akses. Server data belum bisa dihubungi. Coba lagi sebentar.";
        accessState.value = "error";
      }
    } finally {
      if (version === revision) loading.value = false;
      resolveReady();
    }
  }
  onStoreClosed(() => {
    if (accessState.value === "active") void refresh();
  });
  const methods = createAuthMethods({ auth, emulator, afterAuth: refresh });
  void methods
    .finishRedirect()
    .catch((e) => {
      redirectError.value = authErrorText(e);
    })
    .finally(() => {
      onAuthStateChanged(auth, () => {
        void refresh();
      });
    });
  async function loginGoogle() {
    redirectError.value = "";
    if (!configured)
      throw new Error("Isi konfigurasi Firebase terlebih dahulu.");
    await methods.google("login");
  }
  async function linkGoogle() {
    redirectError.value = "";
    await methods.google("link");
  }
  async function login(email: string, password: string) {
    redirectError.value = "";
    if (!configured)
      throw new Error("Isi konfigurasi Firebase terlebih dahulu.");
    await signInWithEmailAndPassword(
      auth,
      email.trim().toLowerCase(),
      password,
    );
    await refresh();
  }
  /** Akun saja, tanpa permohonan usaha: dipakai calon kasir. */
  async function register(email: string, password: string) {
    if (!configured)
      throw new Error("Isi konfigurasi Firebase terlebih dahulu.");
    if (password.length < 8)
      throw new Error("Gunakan kata sandi minimal 8 karakter.");
    await createUserWithEmailAndPassword(
      auth,
      email.trim().toLowerCase(),
      password,
    );
    await refresh();
  }
  async function signup(input: RegistrationInput, password: string) {
    if (!configured)
      throw new Error("Isi konfigurasi Firebase terlebih dahulu.");
    const normalized = validateRegistration(input);
    if (password.length < 8)
      throw new Error("Gunakan kata sandi minimal 8 karakter.");
    await createUserWithEmailAndPassword(auth, normalized.email, password);
    try {
      await submitApplication(normalized);
    } finally {
      await refresh();
    }
  }
  async function logout() {
    await signOut(auth);
    await refresh();
  }
  return {
    user,
    member,
    loading,
    error,
    redirectError,
    online,
    owner,
    ready,
    platformAdmin,
    activeStoreId,
    storeName,
    application,
    subscription,
    accessState,
    accessValid,
    refresh,
    login,
    signup,
    register,
    logout,
    loginGoogle,
    linkGoogle,
    startPhoneVerification: methods.startPhoneVerification,
  };
});
