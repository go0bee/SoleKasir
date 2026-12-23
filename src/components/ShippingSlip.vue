<script setup lang="ts">
// Resi antar untuk ditempel di paket. Sengaja tanpa rincian harga barang.
import type { PosOrder } from "../domain/commerce";
import type { Settings } from "../domain/types";
import { rupiah } from "../domain/business";
import { unitCount } from "../lib/commerce-order-presentation";
import type { PaperFormat } from "../lib/commerce-order-presentation";
defineProps<{ order: PosOrder; settings: Settings; format: PaperFormat }>();
</script>
<template>
  <article
    class="co-slip co-print-copy"
    :class="'co-slip-' + format"
    aria-label="Resi antar"
  >
    <header>
      <strong>{{ settings.name }}</strong>
      <p v-if="settings.phone">{{ settings.phone }}</p>
    </header>
    <p class="co-slip-number">{{ order.number }}</p>
    <section>
      <span class="eyebrow">KIRIM KE</span>
      <h2>{{ order.customerName }}</h2>
      <p>{{ order.customerPhone }}</p>
      <p class="co-slip-address">{{ order.deliveryAddress }}</p>
    </section>
    <dl>
      <div>
        <dt>Jumlah barang</dt>
        <dd>{{ unitCount(order) }}</dd>
      </div>
      <div>
        <dt>Sisa tagihan</dt>
        <dd>{{ order.balance ? rupiah(order.balance) : "Lunas" }}</dd>
      </div>
    </dl>
    <p v-if="order.notes" class="co-slip-notes">
      Catatan: {{ order.notes }}
    </p>
  </article>
</template>
