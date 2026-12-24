<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref } from "vue";
import { Printer, Info, Save } from "lucide-vue-next";
import {
  defaultPrinterPreferences,
  getPrinterPreferences,
  savePrinterPreferences,
} from "../data/printer";
import type { PrinterPreferences } from "../data/printer";
import { paperFormats } from "../lib/commerce-order-presentation";
import { getSettings } from "../data/repository";
import { defaultSettings, dateKey } from "../domain/business";
import type { Settings } from "../domain/types";
import { useSession } from "../stores/session";
import { useTask } from "../components/state";
import AsyncState from "../components/AsyncState.vue";
import "../commerce-management.css";
const session = useSession(),
  task = useTask(),
  saveTask = useTask(),
  settings = ref<Settings>({ ...defaultSettings });
const form = reactive<PrinterPreferences>({ ...defaultPrinterPreferences }),
  preview = ref<HTMLElement>(),
  printing = ref(false);
let printNode: HTMLElement | undefined,
  printStyle: HTMLStyleElement | undefined;
async function load() {
  await task.run(async () => {
    const [preferences, store] = await Promise.all([
      getPrinterPreferences(),
      getSettings(),
    ]);
    Object.assign(form, preferences);
    settings.value = store;
  });
}
async function save() {
  await saveTask.run(async () => {
    await savePrinterPreferences({ ...form });
    return true;
  }, "Pengaturan printer tersimpan untuk nota berikutnya.");
}
function cleanPrint() {
  document.body.classList.remove("cm-test-printing");
  printNode?.remove();
  printStyle?.remove();
  printNode = undefined;
  printStyle = undefined;
  printing.value = false;
  window.removeEventListener("afterprint", cleanPrint);
}
function testPrint() {
  if (!preview.value || printing.value) return;
  cleanPrint();
  printing.value = true;
  printNode = document.createElement("div");
  printNode.className = "cm-print-only";
  for (let i = 0; i < form.copies; i++) {
    const page = document.createElement("div");
    page.className = "cm-print-copy";
    page.append(preview.value.cloneNode(true));
    printNode.append(page);
  }
  printStyle = document.createElement("style");
  const a4 = form.format === "a4",
    // Sama seperti nota di detail order: thermal tanpa tepi halaman, jarak dalam per kertas.
    width = a4 ? "100%" : form.format,
    inset = { "58mm": "5mm", "72mm": "3mm" }[form.format as string] || "4mm";
  printStyle.textContent = `@media print { @page { size: ${a4 ? "A4" : "auto"}; margin: ${a4 ? "12mm" : "0"}; } body.cm-test-printing > .cm-print-only { width: ${width}; margin-inline: ${a4 ? "0" : "auto"}; max-width: 100%; } body.cm-test-printing .cm-receipt { max-width: 100% !important; } body.cm-test-printing .cm-print-copy { padding: ${a4 ? "0" : `3mm ${inset}`}; } }`;
  document.head.append(printStyle);
  document.body.append(printNode);
  document.body.classList.add("cm-test-printing");
  window.addEventListener("afterprint", cleanPrint, { once: true });
  try {
    window.print();
  } catch {
    cleanPrint();
    saveTask.error.value =
      "Dialog cetak tidak bisa dibuka. Gunakan menu cetak pada browser perangkat ini.";
  }
}
onMounted(load);
onBeforeUnmount(cleanPrint);
</script>
<template>
  <div class="commerce-page">
    <header class="page-heading">
      <div>
        <h1>Printer & nota</h1>
        <p>Pilih format nota dan uji hasil cetak dari perangkat ini.</p>
      </div>
      <span class="cm-record-icon"><Printer :size="22" /></span>
    </header>
    <p v-if="saveTask.success.value" class="success-message" role="status">
      {{ saveTask.success.value }}
    </p>
    <AsyncState
      :loading="task.busy.value"
      :error="task.error.value"
      @retry="load"
    >
      <div class="cm-printer-layout">
        <section class="panel cm-panel">
          <div class="cm-panel-heading">
            <div>
              <h2>Pengaturan cetak</h2>
              <p>
                {{
                  session.owner
                    ? "Pengaturan ini dipakai pada nota transaksi berikutnya."
                    : "Format nota diatur pemilik toko. Anda tetap bisa mencoba cetak."
                }}
              </p>
            </div>
          </div>
          <form @submit.prevent="save">
            <div class="form-grid">
              <label class="span-2"
                >Ukuran kertas<select
                  v-model="form.format"
                  :disabled="!session.owner || saveTask.busy.value"
                >
                  <option
                    v-for="entry in paperFormats"
                    :key="entry.value"
                    :value="entry.value"
                  >
                    {{ entry.label }}
                  </option></select
                ><small class="field-help"
                  >Pilih 72 mm bila sisi nota 80 mm terpotong.</small
                ></label
              ><label class="span-2"
                >Jumlah salinan<select
                  v-model.number="form.copies"
                  :disabled="!session.owner || saveTask.busy.value"
                >
                  <option :value="1">1 salinan</option>
                  <option :value="2">2 salinan</option>
                  <option :value="3">3 salinan</option>
                </select></label
              ><label class="check-label span-2"
                ><input
                  v-model="form.showTerms"
                  type="checkbox"
                  :disabled="!session.owner || saveTask.busy.value"
                />Tampilkan syarat pada nota</label
              >
            </div>
            <p v-if="saveTask.error.value" class="form-error" role="alert">
              {{ saveTask.error.value }}
            </p>
            <div class="form-actions">
              <button
                type="button"
                class="button secondary"
                :disabled="printing"
                @click="testPrint"
              >
                <Printer :size="17" />{{
                  printing ? "Dialog cetak terbuka…" : "Uji cetak"
                }}</button
              ><button
                v-if="session.owner"
                class="button"
                :disabled="saveTask.busy.value || !session.online"
              >
                <Save :size="17" />{{
                  saveTask.busy.value ? "Menyimpan…" : "Simpan pengaturan"
                }}
              </button>
            </div>
          </form>
          <p class="cm-note" style="margin-top: 22px">
            <Info :size="17" /><span
              >Pilih printer melalui dialog cetak perangkat. Untuk thermal,
              pilih ukuran kertas sesuai printer, skala 100%, dan matikan
              header/footer browser. Jumlah salinan sudah disiapkan aplikasi;
              gunakan 1 salinan di dialog cetak.</span
            >
          </p>
        </section>
        <section aria-label="Pratinjau nota uji">
          <div class="cm-panel-heading">
            <div>
              <h2>
                {{
                  form.format === "a4" ? "Format A4" : "Thermal " + form.format
                }}
              </h2>
              <p>Contoh nota, bukan transaksi sungguhan.</p>
            </div>
          </div>
          <div class="cm-paper-stage">
            <div
              ref="preview"
              class="cm-receipt"
              :style="{ maxWidth: { '58mm': '220px', '72mm': '262px' }[form.format as string] || '290px' }"
            >
              <h2>{{ settings.name }}</h2>
              <p v-if="settings.address" class="cm-receipt-center">
                {{ settings.address }}
              </p>
              <p v-if="settings.phone" class="cm-receipt-center">
                {{ settings.phone }}
              </p>
              <hr />
              <p class="cm-receipt-center">
                <strong>UJI CETAK · BUKAN TAGIHAN</strong><br />{{
                  dateKey()
                }}
                · WIB
              </p>
              <p>Format: {{ form.format.toUpperCase() }}</p>
              <hr />
              <div class="cm-receipt-line">
                <span>Layanan contoh × 1</span><span>50.000</span>
              </div>
              <div class="cm-receipt-line">
                <span>Produk contoh × 2</span><span>40.000</span>
              </div>
              <hr />
              <div class="cm-receipt-line">
                <span>Subtotal</span><span>90.000</span>
              </div>
              <div class="cm-receipt-line">
                <span>Diskon</span><span>10.000</span>
              </div>
              <div class="cm-receipt-line">
                <strong>TOTAL</strong><strong>Rp80.000</strong>
              </div>
              <div class="cm-receipt-line">
                <span>Tunai</span><span>100.000</span>
              </div>
              <div class="cm-receipt-line">
                <span>Kembalian</span><span>20.000</span>
              </div>
              <hr />
              <p
                v-if="form.showTerms && settings.terms"
                class="cm-receipt-center"
              >
                {{ settings.terms }}
              </p>
              <p class="cm-receipt-center">Terima kasih!</p>
            </div>
          </div>
        </section>
      </div>
    </AsyncState>
  </div>
</template>
