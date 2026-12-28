<script setup lang="ts">
// Label kecil untuk ditempel di barang: satu per baris order.
import type { PosOrder } from "../domain/commerce";
import { dateTime } from "../domain/business";
defineProps<{ order: PosOrder }>();
</script>
<template>
  <article
    v-for="(line, index) in order.lines"
    :key="line.id"
    class="co-label co-print-copy"
  >
    <strong>{{ order.customerName }}</strong>
    <p>{{ line.name }} × {{ line.quantity }}</p>
    <p>{{ line.serviceNames.join(", ") }}</p>
    <p v-if="line.notes">{{ line.notes }}</p>
    <p>
      {{ order.number.slice(0, 12) }} · {{ index + 1 }}/{{ order.lines.length }}
    </p>
    <p v-if="order.dueAt">Janji {{ dateTime(order.dueAt) }}</p>
  </article>
</template>
