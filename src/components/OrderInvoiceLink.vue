<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Copy, Link, MessageCircle } from 'lucide-vue-next';
import type { PosOrder } from '../domain/commerce';
import type { Settings } from '../domain/types';
import type { SharedInvoice } from '../domain/invoices';
import { invoiceFingerprint } from '../domain/invoices';
import { publicCommerceInvoiceSnapshot } from '../lib/commerce-order-presentation';
import { getInvoiceLink, publishInvoice, revokeInvoice } from '../data/invoices';
import { dateTime } from '../domain/business';
import { useTask } from './state';
import { useSession } from '../stores/session';
import { INVOICE_LINK_VALID_DAYS } from '../domain/invoice-policy';

const props = defineProps<{ order: PosOrder; settings: Settings }>();
const session = useSession(), task = useTask(), invoice = ref<SharedInvoice | null>(null);
const confirmation = ref<'publish' | 'revoke'>(), copyStatus = ref(''), loaded = ref(false);
const linkUrl = computed(() => invoice.value ? new URL('/invoice/' + invoice.value.token, window.location.origin).href : '');
const active = computed(() => !!invoice.value?.enabled && invoice.value.expiresAt.toMillis() > Date.now());
const stale = computed(() => !!invoice.value && invoiceFingerprint(invoice.value.snapshot) !== invoiceFingerprint(publicCommerceInvoiceSnapshot(props.order, props.settings)));
const whatsappUrl = computed(() => `https://wa.me/${props.order.customerPhone.replace(/\D/g, '')}?text=${encodeURIComponent(`Invoice ${props.order.number}: ${linkUrl.value}`)}`);
async function load() {
  const id = props.order.id;
  const result = await task.run(async () => ({ invoice: await getInvoiceLink(id) }));
  if (id === props.order.id && result) { invoice.value = result.invoice; loaded.value = true; }
}
async function commit() {
  const id = props.order.id, action = confirmation.value;
  const result = await task.run(async () => {
    if (action === 'revoke') { await revokeInvoice(id); return { invoice: invoice.value ? { ...invoice.value, enabled: false } : null }; }
    return { invoice: await publishInvoice(id) };
  }, action === 'revoke' ? 'Link invoice telah dicabut.' : `Link invoice siap dibagikan dan berlaku ${INVOICE_LINK_VALID_DAYS} hari.`);
  if (id === props.order.id && result) { invoice.value = result.invoice; confirmation.value = undefined; copyStatus.value = ''; }
}
async function copyLink() {
  try { await navigator.clipboard.writeText(linkUrl.value); copyStatus.value = 'Link invoice berhasil disalin.'; }
  catch { copyStatus.value = 'Pilih dan salin link pada kolom di atas.'; }
}
watch(() => props.order.id, () => { invoice.value = null; loaded.value = false; confirmation.value = undefined; copyStatus.value = ''; void load(); }, { immediate: true });
</script>

<template>
  <section class="invoice-link-box no-print" aria-label="Link invoice pelanggan">
    <h3><Link :size="18" /> Link invoice pelanggan</h3>
    <p class="co-note">Bagikan nota yang dapat dibuka pelanggan tanpa masuk ke aplikasi. Link berlaku {{ INVOICE_LINK_VALID_DAYS }} hari sejak diterbitkan atau diperbarui.</p>
    <p v-if="task.busy.value" role="status">Memproses link invoice…</p>
    <p v-if="task.error.value" class="form-error" role="alert">{{ task.error.value }}</p>
    <button v-if="!loaded && !task.busy.value" type="button" class="button secondary" @click="load">Coba lagi</button>
    <p v-if="task.success.value" class="co-note" role="status">{{ task.success.value }}</p>
    <template v-if="invoice">
      <p class="co-note" role="status">{{ !invoice.enabled ? 'Link telah dicabut.' : active ? 'Link aktif.' : 'Link sudah kedaluwarsa.' }} Berlaku hingga {{ dateTime(invoice.expiresAt) }}.</p>
      <label>Link invoice<input :value="linkUrl" readonly @focus="($event.target as HTMLInputElement).select()" /></label>
      <p v-if="stale" class="notice compact">Detail order atau pembayaran telah berubah. Perbarui link agar pelanggan melihat tagihan terbaru.</p>
      <p class="co-note">Terakhir diperbarui {{ dateTime(invoice.updatedAt) }}.</p>
    </template>
    <div v-if="loaded && !confirmation" class="co-actions">
      <button type="button" class="button secondary" :disabled="task.busy.value || !session.online" @click="confirmation = 'publish'">{{ invoice ? 'Perbarui link invoice' : 'Buat link invoice' }}</button>
      <template v-if="active">
        <button type="button" class="button secondary" :disabled="task.busy.value" @click="copyLink"><Copy :size="17" />Salin link</button>
        <a :href="whatsappUrl" target="_blank" rel="noopener noreferrer" class="button secondary"><MessageCircle :size="17" />Bagikan link ke WhatsApp</a>
      </template>
      <button v-if="invoice?.enabled" type="button" class="button secondary" :disabled="task.busy.value || !session.online" @click="confirmation = 'revoke'">Cabut link</button>
    </div>
    <div v-if="confirmation" class="confirmation">
      <p>{{ confirmation === 'publish' ? 'Siapa pun yang memiliki link dapat melihat nama pelanggan, rincian barang, dan tagihan. Nomor telepon pelanggan, alamat, harga pokok, dan catatan internal tidak disertakan.' : 'Cabut link ini? Pelanggan tidak dapat membukanya sampai Anda menerbitkan ulang.' }}</p>
      <div class="co-actions"><button type="button" class="button secondary" :disabled="task.busy.value" @click="confirmation = undefined">Batal</button><button type="button" class="button" :disabled="task.busy.value || !session.online" @click="commit">{{ confirmation === 'publish' ? 'Ya, terbitkan link' : 'Ya, cabut link' }}</button></div>
    </div>
    <p v-if="copyStatus" class="co-note" role="status">{{ copyStatus }}</p>
  </section>
</template>
