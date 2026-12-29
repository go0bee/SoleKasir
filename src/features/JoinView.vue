<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { ArrowRight, Footprints } from "lucide-vue-next";
import { joinStore, openInvitation } from "../data/staff-access";
import { ApiError } from "../lib/api";
import { homePath } from "../lib/home-path";
import type { Invitation } from "../domain/staff-access";
import { dateTime } from "../domain/business";
import { authErrorText } from "../lib/auth-methods";
import { configured } from "../lib/firebase";
import { clearInvite, keepInvite, readInvite } from "../lib/invite-link";
import { useSession } from "../stores/session";
import { useTask } from "../components/state";
import AuthMethods from "../components/AuthMethods.vue";
const session = useSession(),
  router = useRouter(),
  loading = useTask(),
  joining = useTask();
const link = readInvite();
const mode = ref<"login" | "new">("new"),
  email = ref(""),
  password = ref(""),
  busy = ref(false),
  socialBusy = ref(false),
  authError = ref("");
const invite = ref<Invitation | null>(null),
  invalid = ref(false);
const contact = computed(
  () => session.user?.email || session.user?.phoneNumber || "",
);
const locked = computed(
  () =>
    busy.value ||
    socialBusy.value ||
    session.loading ||
    !session.online ||
    !configured,
);
async function submit() {
  if (locked.value) return;
  busy.value = true;
  authError.value = "";
  try {
    if (mode.value === "new")
      await session.register(email.value, password.value);
    else await session.login(email.value, password.value);
  } catch (error) {
    authError.value = authErrorText(error);
  } finally {
    password.value = "";
    busy.value = false;
  }
}
async function check() {
  if (!link || !session.user) return;
  invalid.value = false;
  await loading.run(async () => {
    try {
      show(await openInvitation(link));
    } catch (error) {
      if (!(error instanceof ApiError) || error.code !== "INVITE_NOT_FOUND")
        throw error;
      invalid.value = true;
    }
  });
}
/** Undangan yang sudah dipakai diingat sampai pemilik toko membuka aksesnya. */
function show(value: Invitation) {
  invite.value = value;
  if (value.status === "claimed") keepInvite();
}
const join = () => joining.run(async () => show(await joinStore(link)));
/** Akses dibuka pemilik toko dari perangkatnya, jadi diperiksa saat diminta. */
async function recheck() {
  await joining.run(async () => {
    await session.refresh();
    // Bila belum aktif, undangannya dibaca ulang oleh pemantau akun di bawah.
    if (session.member && session.accessState === "active")
      await router.replace("/app");
  }, "Akses Anda belum dibuka.");
}
async function leave() {
  clearInvite();
  await session.refresh();
  await router.replace(session.user ? homePath(session) : "/login");
}
async function switchAccount() {
  await joining.run(async () => {
    await session.logout();
    mode.value = "login";
  });
}
watch(
  () => !session.loading && session.user?.uid,
  (uid) => {
    if (!uid) return;
    invite.value = null;
    invalid.value = false;
    joining.error.value = "";
    void check();
  },
  { immediate: true },
);
</script>
<template>
  <main class="account-page">
    <RouterLink to="/" class="brand"
      ><span class="brand-mark"><Footprints :size="25" /></span
      ><span>SoleKasir<small>Undangan kasir</small></span></RouterLink
    >
    <section class="panel approval-status join-panel">
      <template v-if="!link">
        <h1>Link undangan tidak lengkap</h1>
        <p class="muted">
          Buka lagi link dari pemilik toko secara utuh. Jika tetap sama, minta
          link baru.
        </p>
        <div class="account-actions">
          <RouterLink to="/login" class="button secondary"
            >Ke halaman masuk</RouterLink
          >
        </div>
      </template>
      <template v-else-if="session.loading && !busy && !socialBusy && !joining.busy.value">
        <h1>Undangan kasir</h1>
        <p class="muted" role="status">Memeriksa akun…</p>
      </template>
      <template v-else-if="!session.user || busy || socialBusy">
        <h1>Anda diundang menjadi kasir</h1>
        <p class="muted">
          Pakai akun Anda sendiri. Pemilik toko tidak pernah melihat kata sandi
          Anda. Nama toko tampil setelah Anda masuk.
        </p>
        <p v-if="!session.online" class="notice" role="alert">
          Anda offline. Sambungkan internet untuk melanjutkan.
        </p>
        <div
          class="cm-tabs"
          role="group"
          aria-label="Punya akun atau belum"
        >
          <button
            type="button"
            :class="{ active: mode === 'new' }"
            :aria-pressed="mode === 'new'"
            :disabled="busy"
            @click="mode = 'new'"
          >
            Buat akun</button
          ><button
            type="button"
            :class="{ active: mode === 'login' }"
            :aria-pressed="mode === 'login'"
            :disabled="busy"
            @click="mode = 'login'"
          >
            Sudah punya akun
          </button>
        </div>
        <form class="inline-form" @submit.prevent="submit">
          <label
            >Email<input
              v-model="email"
              type="email"
              autocomplete="username"
              maxlength="160"
              required /></label
          ><label
            >Kata sandi<input
              v-model="password"
              type="password"
              :autocomplete="
                mode === 'new' ? 'new-password' : 'current-password'
              "
              :minlength="mode === 'new' ? 8 : undefined"
              :placeholder="mode === 'new' ? 'Minimal 8 karakter' : ''"
              required
          /></label>
          <p
            v-if="authError || session.error"
            class="form-error"
            role="alert"
          >
            {{ authError || session.error }}
          </p>
          <button class="button full" :disabled="locked">
            {{
              busy
                ? "Memeriksa akun…"
                : mode === "new"
                  ? "Buat akun dan lanjutkan"
                  : "Masuk dan lanjutkan"
            }}<ArrowRight :size="18" />
          </button>
        </form>
        <div class="auth-divider"><span>atau</span></div>
        <AuthMethods :disabled="busy" @busy-change="socialBusy = $event" />
      </template>
      <template v-else>
        <template v-if="loading.busy.value">
          <h1>Undangan kasir</h1>
          <p class="muted" role="status">Membuka undangan…</p>
        </template>
        <template v-else-if="loading.error.value">
          <h1>Undangan belum terbuka</h1>
          <p class="form-error" role="alert">{{ loading.error.value }}</p>
          <div class="account-actions">
            <button class="button" @click="check">Coba lagi</button>
          </div>
        </template>
        <template v-else-if="invalid">
          <h1>Undangan ini tidak berlaku</h1>
          <p class="muted">
            Mungkin sudah dipakai, dicabut, atau lewat waktunya. Minta link
            baru kepada pemilik toko.
          </p>
          <div class="account-actions">
            <button class="button secondary" @click="leave">
              Tutup undangan
            </button>
          </div>
        </template>
        <template v-else-if="invite && invite.status !== 'open'">
          <h1>
            {{
              invite.status === "rejected"
                ? "Permintaan Anda ditolak"
                : "Menunggu pemilik toko"
            }}
          </h1>
          <p v-if="invite.status === 'rejected'" class="muted">
            Hubungi pemilik {{ invite.storeName }} bila ini keliru. Pemilik toko
            masih bisa membuka akses Anda.
          </p>
          <p v-else class="muted">
            Anda sudah bergabung ke {{ invite.storeName }} dengan akun
            {{ contact }}. Kasir terbuka setelah pemilik toko mengaktifkan akses
            Anda.
          </p>
          <p v-if="joining.error.value" class="form-error" role="alert">
            {{ joining.error.value }}
          </p>
          <p
            v-if="joining.success.value"
            class="success-message"
            role="status"
          >
            {{ joining.success.value }}
          </p>
          <div class="account-actions">
            <button
              class="button"
              :disabled="joining.busy.value || !session.online"
              @click="recheck"
            >
              {{ joining.busy.value ? "Memeriksa…" : "Periksa lagi" }}</button
            ><button
              class="button secondary"
              :disabled="joining.busy.value"
              @click="switchAccount"
            >
              Keluar dari akun
            </button>
          </div>
        </template>
        <template v-else-if="invite">
          <h1>Gabung ke {{ invite.storeName }}</h1>
          <dl class="application-facts">
            <div>
              <dt>Nama kasir</dt>
              <dd>{{ invite.name }}</dd>
            </div>
            <div>
              <dt>Akun Anda</dt>
              <dd>{{ contact }}</dd>
            </div>
            <div>
              <dt>Undangan berlaku sampai</dt>
              <dd>{{ dateTime(invite.expiresAt) }}</dd>
            </div>
          </dl>
          <p class="muted">
            Pemilik toko akan melihat nama dan kontak akun ini, lalu membuka
            akses Anda.
          </p>
          <p v-if="joining.error.value" class="form-error" role="alert">
            {{ joining.error.value }}
          </p>
          <div class="account-actions">
            <button
              class="button"
              :disabled="joining.busy.value || !session.online"
              @click="join"
            >
              {{ joining.busy.value ? "Menyimpan…" : "Gabung" }}</button
            ><button
              class="button secondary"
              :disabled="joining.busy.value"
              @click="switchAccount"
            >
              Pakai akun lain
            </button>
          </div>
        </template>
      </template>
    </section>
  </main>
</template>
<style scoped>
.join-panel h1 {
  margin-top: 0;
}
.join-panel .cm-tabs {
  margin: 24px 0 18px;
}
</style>
