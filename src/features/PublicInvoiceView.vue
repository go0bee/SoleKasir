<script setup lang="ts">
import { ref, watch } from "vue";
import { useRoute } from "vue-router";
import { Download, Printer, Share2, Footprints } from "lucide-vue-next";
import type { InvoiceSnapshot } from "../domain/invoices";
import { getPublicReceipt } from "../data/public-links";
import {
  downloadInvoicePNG,
  downloadInvoicePDF,
  shareInvoiceFile,
} from "../lib/invoice-export";
import { useTask } from "../components/state";
import InvoicePaper from "../components/InvoicePaper.vue";
const route = useRoute(),
  invoice = ref<InvoiceSnapshot>(),
  task = useTask(),
  exporting = useTask();
async function load() {
  invoice.value = undefined;
  await task.run(async () => {
    invoice.value = await getPublicReceipt(String(route.params.token));
  });
}
async function exportFile(format: "png" | "pdf", share = false) {
  if (!invoice.value) return;
  await exporting.run(() =>
    share
      ? shareInvoiceFile(invoice.value!, format)
      : format === "png"
        ? downloadInvoicePNG(invoice.value!)
        : downloadInvoicePDF(invoice.value!),
  );
}
function print() {
  window.print();
}
watch(() => route.params.token, load, { immediate: true });
</script>
<template>
  <main class="public-invoice-page">
    <header class="public-invoice-brand no-print">
      <span class="brand-mark"><Footprints :size="23" /></span
      ><span>Nota pelanggan<small>Dibagikan melalui SoleKasir</small></span>
    </header>
    <section v-if="task.busy.value" class="panel state-block" role="status">
      <strong>Memuat nota…</strong
      ><span>Sebentar, kami mengambil nota yang dibagikan toko.</span>
    </section>
    <section
      v-else-if="task.error.value || !invoice"
      class="panel state-block error-state"
      role="alert"
    >
      <strong>Nota tidak tersedia</strong
      ><span>{{
        task.error.value ||
        "Tautan tidak ditemukan, telah dicabut, atau sudah kedaluwarsa."
      }}</span
      ><button class="button secondary" @click="load">Coba lagi</button>
      <p class="field-help">
        Minta toko mengirim link nota yang baru.
      </p>
    </section>
    <template v-else>
      <div class="invoice-toolbar no-print">
        <div>
          <span class="eyebrow">Simpan atau bagikan</span>
          <p>Nota siap disimpan untuk chat Anda.</p>
        </div>
        <div class="inline-actions">
          <button
            class="button secondary"
            :disabled="exporting.busy.value"
            @click="exportFile('png')"
          >
            <Download :size="17" />Unduh PNG</button
          ><button
            class="button secondary"
            :disabled="exporting.busy.value"
            @click="exportFile('pdf')"
          >
            <Download :size="17" />Unduh PDF</button
          ><button
            class="button secondary"
            :disabled="exporting.busy.value"
            @click="print"
          >
            <Printer :size="17" />Cetak</button
          ><button
            class="button"
            :disabled="exporting.busy.value"
            @click="exportFile('png', true)"
          >
            <Share2 :size="17" />Bagikan PNG
          </button>
        </div>
      </div>
      <p v-if="exporting.busy.value" class="field-help no-print" role="status">
        Menyiapkan berkas nota…
      </p>
      <p v-if="exporting.error.value" class="form-error no-print" role="alert">
        {{ exporting.error.value }}
      </p>
      <InvoicePaper :snapshot="invoice" />
      <div class="invoice-snapshot-note no-print">
        <p>Tagihan di halaman ini mengikuti catatan toko saat halaman dibuka.</p>
        <small>Muat ulang halaman untuk melihat pembayaran terbaru.</small>
      </div>
    </template>
  </main>
</template>
