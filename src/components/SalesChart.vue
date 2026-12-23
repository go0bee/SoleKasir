<script setup lang="ts">
// Grafik batang harian: garis bantu, sumbu nilai, dan keterangan saat disorot.
import { computed, ref } from "vue";
import { rupiah } from "../domain/business";

const props = defineProps<{
  days: { date: string; value: number; count: number }[];
  label: string;
}>();
const active = ref<number>();

// Batas atas dibulatkan ke 1, 2, atau 5 × 10ⁿ per garis supaya angka sumbu mudah dibaca.
const step = computed(() => {
  const raw = Math.max(4, ...props.days.map((d) => d.value)) / 4;
  const power = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].find((n) => n * power >= raw)! * power;
});
const ticks = computed(() => [4, 3, 2, 1, 0].map((n) => n * step.value));
const compact = new Intl.NumberFormat("id-ID", {
  notation: "compact",
  maximumFractionDigits: 1,
});
const dayName = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("id-ID", {
    ...options,
    timeZone: "Asia/Jakarta",
  }).format(new Date(date + "T12:00:00+07:00"));
const every = computed(() => Math.ceil(props.days.length / 8));
</script>

<template>
  <div class="sales-chart" role="img" :aria-label="label">
    <div class="sales-chart-axis" aria-hidden="true">
      <span v-for="tick in ticks" :key="tick">{{ compact.format(tick) }}</span>
    </div>
    <div class="sales-chart-plot" aria-hidden="true" @mouseleave="active = undefined">
      <i v-for="tick in ticks" :key="tick" />
      <div
        v-for="(day, index) in days"
        :key="day.date"
        class="sales-chart-day"
        :class="{ on: active === index }"
        @mouseenter="active = index"
        @click="active = index"
      >
        <span
          :style="{
            height:
              (day.value ? Math.max(1.5, (day.value / ticks[0]) * 100) : 0) +
              '%',
          }"
        />
        <small
          v-if="index % every === 0"
          :class="{ minor: every > 1 && index % (every * 2) }"
          >{{
          dayName(day.date, { day: "numeric", month: "short" })
        }}</small>
        <div
          v-if="active === index"
          class="sales-chart-tip"
          :class="{
            start: index < days.length / 4,
            end: index >= (days.length * 3) / 4,
          }"
        >
          <strong>{{
            dayName(day.date, { weekday: "long", day: "numeric", month: "long" })
          }}</strong>
          <p><b />Penjualan<span>{{ rupiah(day.value) }}</span></p>
          <p>Nota<span>{{ day.count }}</span></p>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.sales-chart { display: flex; gap: 12px; height: 260px; font-size: 12px; color: var(--muted-foreground); }
.sales-chart-axis { display: flex; flex-direction: column; justify-content: space-between; margin: -9px 0 19px; text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.sales-chart-plot { position: relative; flex: 1; min-width: 0; display: flex; margin-bottom: 28px; }
.sales-chart-plot > i { position: absolute; inset-inline: 0; height: 1px; background: var(--border); }
.sales-chart-plot > i:nth-of-type(1) { top: 0; }
.sales-chart-plot > i:nth-of-type(2) { top: 25%; }
.sales-chart-plot > i:nth-of-type(3) { top: 50%; }
.sales-chart-plot > i:nth-of-type(4) { top: 75%; }
.sales-chart-plot > i:nth-of-type(5) { top: 100%; }
.sales-chart-day { position: relative; flex: 1; min-width: 0; display: flex; align-items: flex-end; justify-content: center; }
.sales-chart-day.on { background: color-mix(in srgb, var(--foreground) 4%, transparent); }
.sales-chart-day > span { width: 76%; max-width: 56px; border-radius: 4px 4px 0 0; background: var(--chart-1); }
.sales-chart-day > small { position: absolute; top: calc(100% + 8px); white-space: nowrap; }
.sales-chart-tip { position: absolute; z-index: 5; top: 8px; min-width: 180px; padding: 8px 10px; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--popover); color: var(--popover-foreground); box-shadow: var(--shadow-pop); pointer-events: none; }
.sales-chart-tip.start { left: 0; }
.sales-chart-tip.end { right: 0; }
.sales-chart-tip p { display: flex; align-items: center; gap: 6px; margin-top: 4px; color: var(--muted-foreground); }
.sales-chart-tip p b { width: 10px; height: 10px; border-radius: 2px; background: var(--chart-1); }
.sales-chart-tip p span { margin-left: auto; color: var(--foreground); font-family: var(--mono); font-weight: 500; }
@media (max-width: 640px) {
  .sales-chart { height: 210px; gap: 8px; }
  .sales-chart-day > .minor { display: none; }
}
</style>
