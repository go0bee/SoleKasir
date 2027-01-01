<script setup lang="ts">
import { ref, watch } from "vue";
import { listPlatformInvoices } from "../data/billing";
import { invoiceLabels, longDate, periodLabels } from "../domain/billing";
import type { InvoiceStatus, PlatformInvoice } from "../domain/billing";
import { dateTime, rupiah } from "../domain/business";
import { useTask } from "../components/state";
import AdminShell from "../components/AdminShell.vue";
import AsyncState from "../components/AsyncState.vue";
const task = useTask(),
  status = ref<InvoiceStatus | "">(""),
  rows = ref<PlatformInvoice[]>([]),
  cursor = ref<unknown>(),
  hasMore = ref(false);
async function load(more = false) {
  await task.run(async () => {
    const page = await listPlatformInvoices(
      status.value || undefined,
      more ? cursor.value : undefined,
    );
    rows.value = more ? [...rows.value, ...page.rows] : page.rows;
    cursor.value = page.cursor;
    hasMore.value = page.hasMore;
  });
}
watch(
  status,
  () => {
    rows.value = [];
    hasMore.value = false;
    void load();
  },
  { immediate: true },
);
</script>
<template>
  <AdminShell>
    <div class="commerce-page">
      <header class="page-heading">
        <div>
          <h1>Tagihan langganan</h1>
          <p>Pembayaran semua toko lewat Fintar, yang terbaru di atas.</p>
        </div>
        <label
          >Status<select v-model="status" :disabled="task.busy.value">
            <option value="">Semua</option>
            <option
              v-for="(label, value) in invoiceLabels"
              :key="value"
              :value="value"
            >
              {{ label }}
            </option>
          </select></label
        >
      </header>
      <section class="panel">
        <AsyncState
          :loading="task.busy.value && !rows.length"
          :error="task.error.value"
          :empty="!rows.length"
          empty-title="Belum ada tagihan"
          empty-text="Tagihan muncul setelah pemilik toko memilih paket."
          @retry="load()"
        >
          <div class="bo-scroll">
            <table class="bo-table bo-cards">
              <thead>
                <tr>
                  <th>Toko</th>
                  <th>Paket</th>
                  <th class="num">Jumlah</th>
                  <th>Status</th>
                  <th>Dibuat</th>
                  <th>Dibayar</th>
                  <th>Berlaku sampai</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in rows" :key="row.id">
                  <td>
                    <div>
                      <strong>{{ row.storeName }}</strong
                      ><small v-if="!row.live">Mode uji</small>
                    </div>
                  </td>
                  <td data-label="Paket">
                    {{ row.planName }} {{ periodLabels[row.period] }}
                  </td>
                  <td class="num" data-label="Jumlah">
                    {{ rupiah(row.amount) }}
                  </td>
                  <td data-label="Status">
                    <span
                      class="badge"
                      :class="{
                        green: row.status === 'paid',
                        neutral:
                          row.status === 'expired' || row.status === 'failed',
                      }"
                      >{{ invoiceLabels[row.status] }}</span
                    >
                  </td>
                  <td data-label="Dibuat">{{ dateTime(row.createdAt) }}</td>
                  <td data-label="Dibayar">{{ dateTime(row.paidAt) }}</td>
                  <td data-label="Berlaku sampai">
                    {{ row.paidUntil ? longDate(row.paidUntil) : "—" }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div v-if="hasMore" class="pagination">
            <button
              class="button secondary"
              :disabled="task.busy.value"
              @click="load(true)"
            >
              {{ task.busy.value ? "Memuat…" : "Muat berikutnya" }}
            </button>
          </div>
        </AsyncState>
      </section>
    </div>
  </AdminShell>
</template>
