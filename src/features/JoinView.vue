<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { ArrowRight, Footprints } from "lucide-vue-next";
import { joinAccess } from "../data/staff-access";
import type { StaffInvite } from "../domain/staff-access";
import { dateTime } from "../domain/business";
import { authErrorText } from "../lib/auth-methods";
import { configured } from "../lib/firebase";
import { clearInvite, homePath, readInvite } from "../lib/invite-link";
import { useSession } from "../stores/session";
import { useTask } from "../components/state";
import AuthMethods from "../components/AuthMethods.vue";
const session = useSession(),
  route = useRoute(),
  router = useRouter(),
  loading = useTask(),
  joining = useTask();
const link = route.query.tautan ? null : readInvite();
const mode = ref<"login" | "new">("new"),
  email = ref(""),
  password = ref(""),
  busy = ref(false),
  socialBusy = ref(false),
  authError = ref("");
const invite = ref<StaffInvite | null>(null),
  contact = ref(""),
  blocked = ref(""),
  joined = ref(false),
  checked = ref(false);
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
  checked.value = false;
  await loading.run(async () => {
    const access = await joinAccess();
    contact.value = access.contact;
    const member = await access.ownMembership(link.store);
    joined.value = member?.inviteId === link.token;
    if (joined.value) return;
    invite.value = await access.readInvite(link.store, link.token);
    blocked.value = invite.value ? await access.blocker(link.store) : "";
  });
  checked.value = !loading.error.value;
}
async function join() {
  const ok = await joining.run(async () => {
    await (await joinAccess()).join(link!.store, link!.token);
    return true;
  });
  if (ok) await leave();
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
  () => [session.loading, session.user?.uid],
  () => {
    invite.value = null;
    blocked.value = "";
    joined.value = false;
    checked.value = false;
    joining.error.value = "";
    if (!session.loading) void check();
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
        <h1>Tautan undangan tidak lengkap</h1>
        <p class="muted">
          Buka lagi tautan dari pemilik toko secara utuh. Jika tetap sama, minta
          tautan baru.
        </p>
        <div class="account-actions">
          <RouterLink to="/login" class="button secondary"
            >Ke halaman masuk</RouterLink
          >
        </div>
      </template>
      <template v-else-if="session.loading && !busy && !socialBusy">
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
        <template v-else-if="joined">
          <h1>Anda sudah bergabung</h1>
          <p class="muted">Lihat apakah pemilik toko sudah membuka akses.</p>
          <div class="account-actions">
            <button class="button" @click="leave">Lanjutkan</button>
          </div>
        </template>
        <template v-else-if="checked && !invite">
          <h1>Undangan ini tidak berlaku</h1>
          <p class="muted">
            Mungkin sudah dipakai, dicabut, atau lewat waktunya. Minta tautan
            baru kepada pemilik toko.
          </p>
          <div class="account-actions">
            <button class="button secondary" @click="leave">
              Tutup undangan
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
          <p v-if="blocked" class="form-error" role="alert">{{ blocked }}</p>
          <p v-else class="muted">
            Pemilik toko akan melihat nama dan kontak akun ini, lalu membuka
            akses Anda.
          </p>
          <p v-if="joining.error.value" class="form-error" role="alert">
            {{ joining.error.value }}
          </p>
          <div class="account-actions">
            <button
              v-if="!blocked"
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
