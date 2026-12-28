<script setup lang="ts">
import { ref, inject } from "vue";
import { Save, Store, MessageCircle, ClipboardList } from "lucide-vue-next";
import { getSettings, saveSettings } from "../data/repository";
import { settingsLimits } from "../domain/business";
import { useTask, reloadSettingsKey } from "../components/state";
const form = ref(getSettings()),
  saveTask = useTask(),
  reload = inject(reloadSettingsKey);
async function save() {
  const result = await saveTask.run(async () => {
    saveSettings({ ...form.value });
    return true;
  }, "Pengaturan tersimpan di perangkat ini.");
  if (!result) return;
  form.value = getSettings();
  reload?.();
}
</script>
<template>
  <section class="page-heading">
    <div>
      <h1>Pengaturan toko</h1>
      <p>Identitas, ketentuan, dan pesan untuk pelanggan.</p>
    </div>
  </section>
  <p class="notice">
    Nama toko dibaca dari akun usaha Anda. Isian lain disimpan di perangkat ini
    saja, jadi isi juga di perangkat kasir lainnya.
  </p>
  <form class="settings-form" @submit.prevent="save">
      <section class="panel form-panel">
        <div class="step-heading">
          <Store :size="24" />
          <div>
            <h2>Identitas toko</h2>
            <p>Tampil pada nota dan pesan WhatsApp.</p>
          </div>
        </div>
        <div class="form-grid">
          <label
            >Nama toko<input
              :value="form.name"
              readonly /></label
          ><label
            >WhatsApp toko<input
              v-model="form.phone"
              required
              inputmode="tel"
              placeholder="081234567890" /></label
          ><label class="span-2"
            >Alamat<textarea
              v-model="form.address"
              :maxlength="settingsLimits.address[0]"
              required
            /></label
          ><label
            >Jam operasional<input
              v-model="form.hours"
              :maxlength="settingsLimits.hours[0]"
              placeholder="09.00–18.00 WIB"
          /></label>
        </div>
      </section>
      <section class="panel form-panel">
        <div class="step-heading">
          <ClipboardList :size="24" />
          <div>
            <h2>Ketentuan layanan</h2>
            <p>Informasi penting yang tercetak di nota.</p>
          </div>
        </div>
        <label
          >Ketentuan<textarea
            v-model="form.terms"
            rows="5"
            :maxlength="settingsLimits.terms[0]"
            required
          />
        </label>
      </section>
      <section class="panel form-panel">
        <div class="step-heading">
          <MessageCircle :size="24" />
          <div>
            <h2>Template WhatsApp</h2>
            <p>
              Dipakai tombol Kabari di detail order. Anda periksa dulu, lalu
              kirim sendiri.
            </p>
          </div>
        </div>
        <div class="template-help">
          Gunakan variabel: <code>{nama}</code> <code>{order}</code>
          <code>{estimasi}</code> <code>{total}</code> <code>{sisa}</code>
          <code>{toko}</code>
        </div>
        <label
          >Pesan order diterima<textarea
            v-model="form.receivedTemplate"
            rows="4"
            :maxlength="settingsLimits.receivedTemplate[0]"
            required
          /></label
        ><label
          >Pesan siap diambil<textarea
            v-model="form.readyTemplate"
            rows="4"
            :maxlength="settingsLimits.readyTemplate[0]"
            required
          />
        </label>
      </section>
      <p v-if="saveTask.error.value" class="form-error" role="alert">
        {{ saveTask.error.value }}
      </p>
      <p v-if="saveTask.success.value" class="success-message" role="status">
        {{ saveTask.success.value }}
      </p>
      <div class="form-actions">
        <button
          class="button"
          :disabled="saveTask.busy.value"
        >
          <Save :size="18" />{{
            saveTask.busy.value ? "Menyimpan…" : "Simpan pengaturan"
          }}
        </button>
      </div>
  </form>
</template>
