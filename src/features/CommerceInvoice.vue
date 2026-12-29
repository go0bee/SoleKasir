<script setup lang="ts">
import type { PosOrder } from "../domain/commerce";
import type { Settings } from "../domain/types";
import { rupiah, dateTime } from "../domain/business";
import { channelLabels } from "../domain/commerce";
import { posStatusLabel } from "../lib/commerce-order-presentation";
defineProps<{
  order: PosOrder;
  settings: Settings;
  format?: "58mm" | "80mm" | "a4";
  showTerms?: boolean;
}>();
</script>
<template>
  <article
    class="co-invoice"
    :class="'co-invoice-format-' + (format || 'a4')"
    aria-label="Nota pelanggan"
  >
    <header>
      <span class="eyebrow">NOTA TRANSAKSI</span>
      <h1>{{ settings.name }}</h1>
      <p>
        {{ settings.address }}<br v-if="settings.address" />{{ settings.phone
        }}<span v-if="settings.phone && settings.hours"> · </span
        >{{ settings.hours }}
      </p>
      <strong>{{ order.number }}</strong>
      <p>{{ dateTime(order.createdAt) }} · {{ order.outletName }}</p>
    </header>
    <section class="co-invoice-meta">
      <span class="eyebrow">PELANGGAN</span>
      <h2>{{ order.customerName }}</h2>
      <p>{{ order.customerPhone }}</p>
      <p v-if="order.channel !== 'outlet'">
        {{ channelLabels[order.channel]
        }}{{ order.dropPointName ? ": " + order.dropPointName : ""
        }}{{ order.deliveryAddress ? ": " + order.deliveryAddress : "" }}
      </p>
      <strong v-if="order.dueAt"
        >Estimasi selesai: {{ dateTime(order.dueAt) }}</strong
      >
      <p>
        {{ posStatusLabel(order) }} ·
        {{ order.balance === 0 ? "Lunas" : "Belum lunas" }}
      </p>
    </section>
    <section aria-label="Rincian transaksi">
      <div v-for="line in order.lines" :key="line.id" class="co-detail-line">
        <div>
          <strong>{{ line.name }}</strong>
          <p>
            {{
              line.serviceNames.join(", ") ||
              {
                product: "Produk",
                membership: "Paket member",
                service: "Layanan",
                bundle: "Layanan",
              }[line.kind]
            }}
          </p>
          <p>{{ line.quantity }} × {{ rupiah(line.unitPrice) }}</p>
          <p v-if="line.notes">{{ line.notes }}</p>
        </div>
        <strong>{{ rupiah(line.quantity * line.unitPrice) }}</strong>
      </div>
    </section>
    <section
      class="co-main"
      style="gap: 9px; padding-top: 18px"
      aria-label="Total tagihan"
    >
      <div class="co-summary-line">
        <span>Subtotal</span><strong>{{ rupiah(order.subtotal) }}</strong>
      </div>
      <div class="co-summary-line">
        <span>{{ order.discountInput?.label || "Diskon" }}</span
        ><strong>−{{ rupiah(order.discount) }}</strong>
      </div>
      <div v-if="order.deliveryFee" class="co-summary-line">
        <span>Antar jemput</span
        ><strong>{{ rupiah(order.deliveryFee) }}</strong>
      </div>
      <div class="co-summary-line co-grand">
        <span>Total</span><strong>{{ rupiah(order.total) }}</strong>
      </div>
      <div class="co-summary-line">
        <span>Pembayaran bersih</span><strong>{{ rupiah(order.paid) }}</strong>
      </div>
      <div class="co-summary-line">
        <strong>Sisa tagihan</strong
        ><strong>{{ rupiah(order.balance) }}</strong>
      </div>
    </section>
    <footer class="co-invoice-footer">
      <p v-if="order.notes">Catatan: {{ order.notes }}</p>
      <p v-if="showTerms !== false">{{ settings.terms }}</p>
      <strong>Terima kasih atas kepercayaan Anda.</strong>
    </footer>
  </article>
</template>
