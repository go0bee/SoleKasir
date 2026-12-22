<script setup lang="ts">
// Ilustrasi nota dengan data contoh, dipakai di halaman publik.
import { Check } from "lucide-vue-next";
const stages = [
  { label: "Diterima", hint: "Nota dibuat, DP dicatat" },
  { label: "Diproses", hint: "Dikerjakan di outlet" },
  { label: "Selesai", hint: "Siap diambil" },
  { label: "Diambil", hint: "Lunas dan diserahkan" },
];
</script>
<template>
  <figure class="nota on-light" aria-label="Ilustrasi nota SoleKasir dengan data contoh">
    <div class="nota-head">
      <div>
        <span>Outlet utama</span>
        <strong class="nota-mono">SK-001</strong>
      </div>
      <span class="badge neutral">Data contoh</span>
    </div>
    <div class="nota-row">
      <div><strong>Sneakers putih</strong><span>Cuci mendalam</span></div>
      <span class="nota-mono">Rp 60.000</span>
    </div>
    <div class="nota-row">
      <div><strong>Canvas hitam</strong><span>Perbaikan ringan</span></div>
      <span class="nota-mono">Rp 40.000</span>
    </div>
    <div class="nota-total">
      <span>Total</span><strong class="nota-mono">Rp 100.000</strong>
      <span>DP diterima</span><span class="nota-mono">Rp 40.000</span>
      <span>Sisa tagihan</span><span class="nota-mono">Rp 60.000</span>
    </div>
    <ol class="nota-stages">
      <li v-for="(stage, index) in stages" :key="stage.label" :class="{ done: index < 2, now: index === 2 }">
        <i><Check v-if="index < 2" :size="13" /></i>
        <div><strong>{{ stage.label }}</strong><span>{{ stage.hint }}</span></div>
      </li>
    </ol>
  </figure>
</template>
<style scoped>
.nota {
  --cut: 7px;
  margin: 0;
  padding: 28px 26px 30px;
  color: var(--foreground);
  background: var(--card);
  font-size: 14px;
  /* tepi bawah bergerigi seperti kertas struk */
  mask: linear-gradient(#000 0 0) top / 100% calc(100% - var(--cut)) no-repeat,
    linear-gradient(135deg, #000 50%, #0000 0) bottom left / calc(var(--cut) * 2) var(--cut) repeat-x;
  border-radius: var(--radius-xl) var(--radius-xl) 0 0;
}
.nota-mono { font-family: var(--mono); font-variant-numeric: tabular-nums; white-space: nowrap; }
.nota-head,
.nota-row { display: flex; justify-content: space-between; align-items: center; gap: 14px; padding-bottom: 16px; border-bottom: 1px solid var(--border); }
.nota-head { align-items: flex-start; }
.nota-row { padding-top: 14px; padding-bottom: 14px; }
.nota-head div > span,
.nota-row div > span,
.nota-stages span { display: block; color: var(--muted-foreground); font-size: 13px; }
.nota-head strong { font-size: 19px; letter-spacing: -0.02em; }
.nota-total { display: grid; grid-template-columns: 1fr auto; align-items: baseline; gap: 6px; padding: 16px 0; border-bottom: 1px dashed var(--input); color: var(--muted-foreground); }
.nota-total .nota-mono { text-align: right; }
.nota-total strong { color: var(--foreground); font-size: 22px; letter-spacing: -0.03em; }
.nota-stages { list-style: none; margin: 18px 0 0; padding: 0; }
.nota-stages li { position: relative; display: flex; gap: 12px; padding-bottom: 14px; }
.nota-stages li:last-child { padding-bottom: 4px; }
.nota-stages li:not(:last-child)::before { content: ""; position: absolute; left: 10px; top: 22px; bottom: 0; width: 2px; background: var(--border); }
.nota-stages li.done::before { background: var(--primary); }
.nota-stages i { display: grid; place-items: center; flex-shrink: 0; width: 22px; height: 22px; border: 2px solid var(--input); border-radius: 50%; background: var(--card); }
.nota-stages .done i { background: var(--primary); border-color: var(--primary); color: var(--primary-foreground); }
.nota-stages .now i { border-color: var(--primary); box-shadow: 0 0 0 4px var(--muted); }
</style>
