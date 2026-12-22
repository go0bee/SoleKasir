<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";
import { Footprints, ArrowRight } from "lucide-vue-next";
import { useSession } from "../stores/session";
import { configured, emulator } from "../lib/firebase";
import { authErrorText } from "../lib/auth-methods";
import NotaPreview from "../components/NotaPreview.vue";
import AuthMethods from "../components/AuthMethods.vue";
const session = useSession(),
  router = useRouter(),
  email = ref(""),
  password = ref(""),
  busy = ref(false),
  socialBusy = ref(false),
  error = ref("");
async function authenticated() {
  await router.push(
    session.member && session.accessState === "active"
      ? "/app"
      : session.platformAdmin
        ? "/admin/subscriptions"
        : "/pending",
  );
}
async function submit() {
  if (busy.value || socialBusy.value) return;
  busy.value = true;
  error.value = "";
  try {
    await session.login(email.value.trim(), password.value);
    await authenticated();
  } catch (e) {
    error.value = authErrorText(e);
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <main class="login-page">
    <section class="login-story on-brand">
      <RouterLink to="/" class="brand">
        <span class="brand-mark"><Footprints :size="28" /></span
        ><span>SoleKasir</span>
      </RouterLink>
      <div>
        <h1>Semua order toko, di satu tempat.</h1>
        <p>Lanjutkan pekerjaan hari ini: order yang diproses, siap diambil, dan belum lunas.</p>
      </div>
      <div class="login-nota"><NotaPreview /></div>
    </section>
    <section class="login-form">
      <div class="mobile-login-brand">
        <Footprints :size="28" /><strong>SoleKasir</strong>
      </div>
      <h2>Masuk ke toko</h2>
      <p class="muted">Masuk dengan akun usaha Anda atau akun tim toko.</p>
      <div v-if="!configured" class="notice">
        Konfigurasi Firebase belum tersedia. Isi file .env.local mengikuti
        README untuk menghubungkan toko, atau jalankan emulator.
      </div>
      <div v-if="emulator" class="notice">
        Mode pengembangan Firebase Emulator. Setelah seed: owner@solekasir.test
        atau kasir@solekasir.test, kata sandi SoleDemo123! Transaksi tersimpan
        di emulator.
      </div>
      <AuthMethods
        :disabled="busy"
        @authenticated="authenticated"
        @busy-change="socialBusy = $event"
      />
      <div class="auth-divider"><span>atau masuk dengan email</span></div>
      <form @submit.prevent="submit">
        <label
          >Email<input
            v-model="email"
            type="email"
            autocomplete="username"
            placeholder="nama@tokomu.com"
            required /></label
        ><label
          >Kata sandi<input
            v-model="password"
            type="password"
            autocomplete="current-password"
            placeholder="Masukkan kata sandi"
            required
        /></label>
        <p
          v-if="error || session.redirectError || session.error"
          class="form-error"
          role="alert"
        >
          {{ error || session.redirectError || session.error }}
        </p>
        <button
          class="button full"
          type="submit"
          :disabled="
            busy ||
            socialBusy ||
            session.loading ||
            !session.online ||
            !configured
          "
        >
          {{ busy ? "Memeriksa akun…" : "Masuk ke ruang kerja"
          }}<ArrowRight :size="18" />
        </button>
      </form>
      <p class="login-help">
        <RouterLink to="/" class="text-link">Tentang SoleKasir</RouterLink><br />
        Pemilik usaha baru?
        <RouterLink to="/signup" class="text-link">Daftarkan usaha</RouterLink
        ><br />Lupa kata sandi? Hubungi pengelola SoleKasir atau pemilik toko.
      </p>
      <button
        v-if="session.user && !session.member"
        class="button secondary full"
        @click="session.logout()"
      >
        Keluar dari akun ini
      </button>
    </section>
  </main>
</template>
