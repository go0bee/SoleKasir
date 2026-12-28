<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { Check, RefreshCw } from "lucide-vue-next";
import { finishWork, listOpenWork } from "../data/backoffice";
import type { Work } from "../domain/backoffice";
import { useSession } from "../stores/session";
import { useTask } from "../components/state";
import AsyncState from "../components/AsyncState.vue";
import "../commerce-management.css";
import "../backoffice.css";
const session = useSession(),
  task = useTask(),
  doneTask = useTask(),
  rows = ref<Work[]>([]),
  person = ref("");
const people = computed(() => [
  ...new Map(rows.value.map((row) => [row.employeeId, row.employeeName])),
]);
const shown = computed(() =>
  rows.value.filter((row) => !person.value || row.employeeId === person.value),
);
const load = () =>
  task.run(async () => {
    rows.value = await listOpenWork();
  });
async function finish(row: Work) {
  await doneTask.run(async () => {
    await finishWork(row.orderId, row.lineIndex);
    rows.value = rows.value.filter((entry) => entry.id !== row.id);
  }, `${row.lineName} selesai dikerjakan ${row.employeeName}.`);
}
onMounted(load);
</script>
<template>
  <div class="commerce-page">
    <header class="page-heading">
      <div>
        <h1>Pekerjaan</h1>
        <p>Barang yang sudah dibagikan ke tim dan belum selesai.</p>
      </div>
      <button
        class="icon-button"
        aria-label="Perbarui daftar pekerjaan"
        :disabled="task.busy.value"
        @click="load()"
      >
        <RefreshCw :size="18" />
      </button>
    </header>
    <p v-if="doneTask.success.value" class="success-message" role="status">
      {{ doneTask.success.value }}
    </p>
    <p v-if="doneTask.error.value" class="notice" role="alert">
      {{ doneTask.error.value }}
    </p>
    <section class="panel">
      <div v-if="people.length > 1" class="bo-tools">
        <select v-model="person" aria-label="Saring karyawan">
          <option value="">Semua karyawan</option>
          <option v-for="[id, name] in people" :key="id" :value="id">
            {{ name }}
          </option>
        </select>
      </div>
      <AsyncState
        :loading="task.busy.value"
        :error="task.error.value"
        :empty="!shown.length"
        empty-title="Tidak ada pekerjaan tertunda"
        empty-text="Pilih petugas saat membuat order, atau dari detail order."
        @retry="load()"
        ><table class="bo-table bo-cards">
          <thead>
            <tr>
              <th>Barang</th>
              <th>Petugas</th>
              <th>Order</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in shown" :key="row.id">
              <td>
                <div>
                  <strong>{{ row.lineName }}</strong
                  ><small>{{ row.quantity }} unit</small>
                </div>
              </td>
              <td data-label="Petugas">{{ row.employeeName }}</td>
              <td data-label="Order">
                <RouterLink :to="'/orders/' + row.orderId" class="text-link">{{
                  row.orderNumber.slice(0, 12)
                }}</RouterLink>
              </td>
              <td class="act">
                <button
                  class="button secondary"
                  :disabled="doneTask.busy.value || !session.online"
                  @click="finish(row)"
                >
                  <Check :size="16" />Selesai
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </AsyncState>
    </section>
  </div>
</template>
