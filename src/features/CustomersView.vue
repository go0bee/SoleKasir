<script setup lang="ts">
import { ref, reactive, onBeforeUnmount, onMounted, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import {
  Plus,
  Search,
  ArrowLeft,
  Phone,
  Pencil,
  ChevronRight,
  Download,
} from "lucide-vue-next";
import {
  listCustomers,
  saveCustomer,
  getCustomer,
} from "../data/repository";
import type { Customer } from "../domain/types";
import type { PosOrder } from "../domain/commerce";
import { getCustomerSummary, listPosOrders } from "../data/commerce";
import { csv, dateKey, dateTime, normalizePhone, rupiah } from "../domain/business";
import { useSession } from "../stores/session";
import { downloadCsv, useTask, errorText } from "../components/state";
import AsyncState from "../components/AsyncState.vue";
import MemberCard from "../components/MemberCard.vue";
import "../commerce-management.css";
const route = useRoute(),
  router = useRouter(),
  session = useSession(),
  rows = ref<Customer[]>([]),
  posOrders = ref<PosOrder[]>([]),
  posCursor = ref<unknown>(),
  posMore = ref(false),
  detail = ref<Customer>(),
  search = ref(""),
  cursor = ref<unknown>(),
  hasMore = ref(false),
  editing = ref(false),
  form = reactive({ name: "", phone: "", notes: "", address: "", labels: "" }),
  editId = ref<string>(),
  saving = ref(false),
  formError = ref("");
const { busy, error, run } = useTask();
async function load(more = false) {
  await run(async () => {
    if (route.params.id) {
      detail.value = await getCustomer(String(route.params.id));
      void loadSummary();
      await loadPosOrders(false);
    } else {
      const page = await listCustomers(
        search.value,
        more && hasMore.value ? cursor.value : undefined,
      );
      rows.value = more ? [...rows.value, ...page.rows] : page.rows;
      cursor.value = page.cursor;
      hasMore.value = page.hasMore;
    }
  });
}
// Ringkasan berdiri sendiri: gagal di sini tidak menutup profil dan riwayat.
const summary = ref<Awaited<ReturnType<typeof getCustomerSummary>>>(),
  summaryFailed = ref(false);
async function loadSummary() {
  const id = String(route.params.id);
  summary.value = undefined;
  summaryFailed.value = false;
  try {
    const result = await getCustomerSummary(id);
    if (id === route.params.id) summary.value = result;
  } catch (e) {
    console.error("Ringkasan pelanggan belum terbaca:", e);
    if (id === route.params.id) summaryFailed.value = true;
  }
}
function memberSold() {
  void loadSummary();
  void loadPosOrders(false);
}
// Ekspor membaca 25 pelanggan sekali jalan dan bisa dihentikan.
const exporting = ref(false),
  exported = ref(0),
  exportNote = ref(""),
  exportError = ref("");
let exportStopped = false;
function stopExport() {
  exportStopped = true;
}
async function exportCustomers() {
  if (exporting.value) return;
  exporting.value = true;
  exportStopped = false;
  exported.value = 0;
  exportNote.value = exportError.value = "";
  const table: string[][] = [["Nama", "Telepon", "Alamat", "Label", "Catatan"]];
  try {
    let next: unknown;
    do {
      const page = await listCustomers("", next);
      if (exportStopped) {
        exportNote.value = "Ekspor dihentikan. Tidak ada berkas yang dibuat.";
        return;
      }
      for (const customer of page.rows)
        table.push([
          customer.name,
          customer.phone,
          customer.address || "",
          (customer.labels || []).join(", "),
          customer.notes,
        ]);
      exported.value = table.length - 1;
      next = page.hasMore ? page.cursor : undefined;
    } while (next);
    downloadCsv(csv(table), `pelanggan-${dateKey()}.csv`);
    exportNote.value = `${exported.value} pelanggan diekspor. Berkas ini berisi data pribadi, simpan baik-baik.`;
  } catch (e) {
    exportError.value = errorText(e);
  } finally {
    exporting.value = false;
  }
}
onBeforeUnmount(stopExport);
async function loadPosOrders(more = false) {
  const page = await listPosOrders(
    { customerId: String(route.params.id) },
    more ? posCursor.value : undefined,
  );
  posOrders.value = more ? [...posOrders.value, ...page.rows] : page.rows;
  posCursor.value = page.cursor;
  posMore.value = page.hasMore;
}
function openForm(customer?: Customer) {
  editId.value = customer?.id;
  Object.assign(form, {
    name: customer?.name || "",
    phone: customer?.phone || "",
    notes: customer?.notes || "",
    address: customer?.address || "",
    labels: (customer?.labels || []).join(", "),
  });
  formError.value = "";
  editing.value = true;
}
async function save() {
  if (saving.value) return;
  saving.value = true;
  formError.value = "";
  try {
    const id = await saveCustomer(
      {
        name: form.name.trim(),
        phone: normalizePhone(form.phone),
        notes: form.notes.trim(),
        address: form.address.trim(),
        labels: [
          ...new Set(
            form.labels
              .split(",")
              .map((label) => label.trim())
              .filter(Boolean),
          ),
        ],
      },
      editId.value,
    );
    editing.value = false;
    await router.push("/customers/" + id);
    await load();
  } catch (e) {
    formError.value = errorText(e);
  } finally {
    saving.value = false;
  }
}
watch(
  () => route.params.id,
  () => {
    detail.value = undefined;
    void load();
  },
);
onMounted(() => load());
</script>
<template>
  <RouterLink v-if="route.params.id" to="/customers" class="back-link"
    ><ArrowLeft :size="17" />Semua pelanggan</RouterLink
  >
  <section class="page-heading">
    <div>
      <h1>{{ detail ? detail.name : "Pelanggan" }}</h1>
      <p>
        {{
          detail
            ? "Informasi dan riwayat order pelanggan."
            : "Kontak, alamat, dan riwayat titipan tiap pelanggan."
        }}
      </p>
    </div>
    <div class="inline-actions">
      <button
        v-if="session.owner && !route.params.id"
        type="button"
        class="button secondary"
        :disabled="!exporting && !session.online"
        @click="exporting ? stopExport() : exportCustomers()"
      >
        <Download v-if="!exporting" :size="17" />{{
          exporting ? "Hentikan ekspor" : "Ekspor CSV"
        }}
      </button>
      <button
        class="button"
        :disabled="!session.online"
        @click="openForm(detail)"
      >
        <component :is="detail ? Pencil : Plus" :size="18" />{{
          detail ? "Edit pelanggan" : "Tambah pelanggan"
        }}
      </button>
    </div>
  </section>
  <template v-if="!route.params.id">
    <p v-if="exporting" class="notice compact" role="status">
      {{ exported }} pelanggan terbaca…
    </p>
    <p v-else-if="exportNote" class="notice compact" role="status">
      {{ exportNote }}
    </p>
    <p v-if="exportError" class="notice" role="alert">
      Ekspor belum selesai. {{ exportError }}
    </p>
  </template>
  <section v-if="editing" class="panel form-panel">
    <div class="panel-heading">
      <h2>{{ editId ? "Edit pelanggan" : "Pelanggan baru" }}</h2>
      <button class="button quiet" :disabled="saving" @click="editing = false">
        Tutup
      </button>
    </div>
    <form @submit.prevent="save">
      <div class="form-grid">
        <label
          >Nama pelanggan<input
            v-model="form.name"
            required
            maxlength="100"
            placeholder="Nama lengkap" /></label
        ><label
          >Nomor WhatsApp<input
            v-model="form.phone"
            required
            inputmode="tel"
            placeholder="081234567890" /></label
        ><label class="span-2"
          >Alamat<textarea
            v-model="form.address"
            maxlength="500"
            placeholder="Alamat pelanggan atau tujuan pengantaran"
          />
        </label>
        <label class="span-2"
          >Label khusus<input
            v-model="form.labels"
            maxlength="810"
            placeholder="Contoh: VIP, Langganan, Reseller"
          /><small class="field-help"
            >Pisahkan dengan koma. Maksimal 10 label, masing-masing 80
            karakter.</small
          ></label
        >
        <label class="span-2"
          >Catatan<textarea
            v-model="form.notes"
            maxlength="1000"
            placeholder="Preferensi atau informasi yang perlu diketahui tim"
          />
        </label>
      </div>
      <p class="field-help">
        Tulis 08 atau 62, keduanya bisa. Satu nomor hanya untuk satu pelanggan.
      </p>
      <p v-if="formError" class="form-error" role="alert">{{ formError }}</p>
      <div class="form-actions">
        <button
          type="button"
          class="button secondary"
          :disabled="saving"
          @click="editing = false"
        >
          Batal</button
        ><button class="button" :disabled="saving || !session.online">
          {{ saving ? "Menyimpan…" : "Simpan pelanggan" }}
        </button>
      </div>
    </form>
  </section>
  <AsyncState :loading="busy" :error="error" @retry="load()"
    ><template v-if="detail"
      ><section class="customer-profile panel">
        <span class="avatar large">{{
          detail.name.slice(0, 1).toUpperCase()
        }}</span>
        <div>
          <h2>{{ detail.name }}</h2>
          <a
            :href="'https://wa.me/' + detail.phone"
            target="_blank"
            rel="noopener"
            class="text-link"
            ><Phone :size="16" />+{{ detail.phone }}</a
          >
          <p class="muted">Pelanggan sejak {{ dateTime(detail.createdAt) }}</p>
          <p v-if="detail.notes">{{ detail.notes }}</p>
          <p v-if="detail.address">{{ detail.address }}</p>
          <p v-if="detail.labels?.length">
            <span
              v-for="label in detail.labels"
              :key="label"
              class="badge neutral customer-label"
              >{{ label }}</span
            >
          </p>
        </div>
        <RouterLink
          :to="'/orders/new?customer=' + detail.id"
          class="button secondary"
          ><Plus :size="18" />Buat order</RouterLink
        >
      </section>
      <section class="panel cm-panel" aria-label="Ringkasan order">
        <p v-if="summaryFailed" class="notice" role="alert">
          Ringkasan belum bisa dimuat.
          <button type="button" class="text-link" @click="loadSummary">
            Coba lagi
          </button>
        </p>
        <template v-else>
          <dl class="cm-facts" style="border: 0; padding-top: 0">
            <div>
              <dt>Jumlah order</dt>
              <dd>{{ summary ? summary.orders : "…" }}</dd>
            </div>
            <div>
              <dt>Nilai order</dt>
              <dd>{{ summary ? rupiah(summary.value) : "…" }}</dd>
            </div>
            <div>
              <dt>Sisa tagihan</dt>
              <dd>{{ summary ? rupiah(summary.balance) : "…" }}</dd>
            </div>
          </dl>
          <p class="field-help" style="margin-top: 14px">
            Tanpa order yang dibatalkan. Nilai order bukan uang yang sudah
            diterima.
          </p>
        </template>
      </section>
      <MemberCard
        :key="detail.id"
        :customer="detail"
        @sold="memberSold"
      />
      <section class="panel">
        <div class="panel-heading">
          <div>
            <h2>Riwayat transaksi</h2>
            <p>Order layanan, bundling, dan produk.</p>
          </div>
        </div>
        <AsyncState
          :empty="!posOrders.length"
          empty-title="Belum pernah menitipkan barang"
          empty-text="Order pertamanya akan tercatat di sini."
        >
          <RouterLink
            v-for="order in posOrders"
            :key="order.id"
            :to="'/orders/' + order.id"
            class="customer-row ws-history-row"
          >
            <span
              ><strong>{{ order.number }}</strong
              ><small
                >{{ dateTime(order.createdAt) }} ·
                {{
                  order.cancelled
                    ? "Dibatalkan"
                    : order.collected
                      ? "Diambil"
                      : order.status === "done"
                        ? "Selesai"
                        : "Diproses"
                }}</small
              ></span
            >
            <strong>{{ rupiah(order.total) }}</strong
            ><ChevronRight :size="18" />
          </RouterLink>
        </AsyncState>
        <div v-if="posMore" class="pagination">
          <button
            class="button secondary"
            :disabled="busy"
            @click="run(() => loadPosOrders(true))"
          >
            Muat transaksi berikutnya
          </button>
        </div>
      </section>
      </template
    >
    <section v-else class="panel">
      <form class="search-bar" @submit.prevent="load()">
        <Search :size="20" /><input
          v-model="search"
          aria-label="Cari nama atau nomor pelanggan"
          placeholder="Cari awal nama atau nomor WhatsApp…"
        /><button class="button secondary" :disabled="busy">Cari</button>
      </form>
      <p class="search-hint">
        Pencarian menggunakan awal nama atau nomor, bukan kata di tengah.
      </p>
      <AsyncState
        :empty="!rows.length"
        empty-title="Nama itu belum tercatat"
        empty-text="Coba awalan nama atau nomor lain, atau tambahkan sebagai pelanggan baru."
        ><RouterLink
          v-for="customer in rows"
          :key="customer.id"
          :to="'/customers/' + customer.id"
          class="customer-row"
          ><span class="avatar">{{
            customer.name.slice(0, 1).toUpperCase()
          }}</span
          ><span
            ><strong>{{ customer.name }}</strong
            ><small>+{{ customer.phone }}</small
            ><small v-if="customer.labels?.length">{{
              customer.labels.join(" · ")
            }}</small></span
          ><ChevronRight :size="18" /></RouterLink
      ></AsyncState>
      <div v-if="hasMore" class="pagination">
        <button class="button secondary" :disabled="busy" @click="load(true)">
          Muat pelanggan berikutnya
        </button>
      </div>
    </section></AsyncState
  >
</template>
