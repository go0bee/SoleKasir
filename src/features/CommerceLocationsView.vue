<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { Plus, Pencil, MapPin, Store, Info } from "lucide-vue-next";
import { listLocations, saveLocation } from "../data/commerce";
import type { Location } from "../domain/commerce";
import { useSession } from "../stores/session";
import { useTask } from "../components/state";
import AsyncState from "../components/AsyncState.vue";
import "../commerce-management.css";
const session = useSession(),
  task = useTask(),
  saveTask = useTask();
const rows = ref<Location[]>([]),
  tab = ref<Location["kind"]>("outlet"),
  search = ref(""),
  editing = ref(false),
  editId = ref<string>(),
  closing = ref("");
const activeOutlets = computed(
  () => rows.value.filter((r) => r.kind === "outlet" && r.active).length,
);
const form = reactive<Omit<Location, "id">>({
  kind: "outlet",
  name: "",
  address: "",
  phone: "",
  active: true,
});
const label = computed(() =>
  tab.value === "outlet" ? "outlet" : "drop point",
);
const filtered = computed(() =>
  rows.value.filter(
    (r) =>
      r.kind === tab.value &&
      [r.name, r.address, r.phone]
        .join(" ")
        .toLocaleLowerCase("id")
        .includes(search.value.trim().toLocaleLowerCase("id")),
  ),
);
async function load() {
  if (session.owner)
    await task.run(async () => {
      rows.value = await listLocations();
    });
}
function changeTab(value: Location["kind"]) {
  tab.value = value;
  editing.value = false;
  search.value = "";
}
function edit(row?: Location) {
  editId.value = row?.id;
  Object.assign(form, {
    kind: row?.kind || tab.value,
    name: row?.name || "",
    address: row?.address || "",
    phone: row?.phone || "",
    active: row?.active ?? true,
  });
  saveTask.error.value = "";
  saveTask.success.value = "";
  editing.value = true;
}
async function save() {
  const ok = await saveTask.run(async () => {
    await saveLocation(
      {
        ...form,
        name: form.name.trim(),
        address: form.address.trim(),
        phone: form.phone.trim(),
      },
      editId.value,
    );
    return true;
  }, "Lokasi tersimpan.");
  if (ok) {
    editing.value = false;
    await load();
  }
}
/** Saat masa habis server hanya menerima ini: outlet dinonaktifkan, isian lain tetap sama. */
async function closeOutlet(row: Location) {
  const ok = await saveTask.run(async () => {
    const { id, ...data } = row;
    await saveLocation({ ...data, active: false }, id);
    return true;
  }, `Outlet ${row.name} sudah ditutup.`);
  if (ok) {
    closing.value = "";
    await load();
  }
}
onMounted(load);
</script>
<template>
  <div class="commerce-page">
    <header class="page-heading">
      <div>
        <h1>Outlet & drop point</h1>
        <p>
          Kelola lokasi pengerjaan dan titik penerimaan barang.
          <template v-if="session.subscription?.plan?.maxOutlets"
            >Paket {{ session.subscription.plan.name }}: maksimal
            {{ session.subscription.plan.maxOutlets }} outlet aktif.</template
          >
        </p>
      </div>
      <button
        v-if="session.owner && !session.readOnly"
        class="button"
        :disabled="!session.online"
        @click="edit()"
      >
        <Plus :size="18" />Tambah {{ label }}
      </button>
    </header>
    <p v-if="saveTask.success.value" class="success-message" role="status">
      {{ saveTask.success.value }}
    </p>
    <p
      v-if="session.readOnly && activeOutlets > 1"
      class="notice"
      role="status"
    >
      Ingin paket dengan outlet lebih sedikit? Tutup dulu shift di outlet yang
      tidak dipakai, lalu tutup outletnya di sini. Setelah itu pilih paket di
      menu Langganan.
    </p>
    <div class="cm-tabs" role="tablist" aria-label="Jenis lokasi">
      <button
        role="tab"
        :aria-selected="tab === 'outlet'"
        :disabled="saveTask.busy.value"
        @click="changeTab('outlet')"
      >
        Outlet</button
      ><button
        role="tab"
        :aria-selected="tab === 'drop_point'"
        :disabled="saveTask.busy.value"
        @click="changeTab('drop_point')"
      >
        Drop point
      </button>
    </div>
    <section
      v-if="editing && session.owner && !session.readOnly"
      class="panel cm-panel cm-editor">
      <div class="cm-panel-heading">
        <div>
          <span class="cm-kicker">{{
            editId ? "PERBARUI LOKASI" : "LOKASI BARU"
          }}</span>
          <h2>{{ editId ? "Edit" : "Tambah" }} {{ label }}</h2>
        </div>
        <button
          class="button quiet"
          :disabled="saveTask.busy.value"
          @click="editing = false"
        >
          Tutup
        </button>
      </div>
      <form @submit.prevent="save">
        <div class="form-grid">
          <label
            >Nama {{ label
            }}<input
              v-model="form.name"
              maxlength="160"
              required
              placeholder="Contoh: Cabang Selatan" /></label
          ><label
            >Nomor telepon <small class="cm-muted">Opsional</small
            ><input
              v-model="form.phone"
              type="tel"
              maxlength="80"
              placeholder="Contoh: 081234567890" /></label
          ><label class="span-2"
            >Alamat<textarea
              v-model="form.address"
              maxlength="1000"
              placeholder="Jalan, nomor, dan petunjuk lokasi"
            /></label
          ><label class="check-label span-2"
            ><input v-model="form.active" type="checkbox" />Aktif dan dapat
            dipilih pada order baru</label
          >
        </div>
        <p v-if="saveTask.error.value" class="form-error" role="alert">
          {{ saveTask.error.value }}
        </p>
        <div class="form-actions">
          <button
            type="button"
            class="button secondary"
            :disabled="saveTask.busy.value"
            @click="editing = false"
          >
            Batal</button
          ><button
            class="button"
            :disabled="saveTask.busy.value || !session.online"
          >
            {{ saveTask.busy.value ? "Menyimpan…" : "Simpan lokasi" }}
          </button>
        </div>
      </form>
    </section>
    <section class="panel cm-panel">
      <label
        >Cari {{ label
        }}<input
          v-model="search"
          type="search"
          placeholder="Cari nama, alamat, atau nomor telepon…"
      /></label>
    </section>
    <AsyncState
      :loading="task.busy.value"
      :error="task.error.value"
      :empty="!filtered.length"
      :empty-title="search ? 'Lokasi tidak ditemukan' : 'Belum ada ' + label"
      :empty-text="
        search
          ? 'Coba pencarian lainnya.'
          : 'Tambahkan lokasi pertama agar bisa dipilih saat membuat order.'
      "
      @retry="load"
      ><section class="panel cm-panel cm-record-list">
        <article v-for="row in filtered" :key="row.id" class="cm-record">
          <span class="cm-record-icon"
            ><component :is="row.kind === 'outlet' ? Store : MapPin" :size="21"
          /></span>
          <div class="cm-record-copy">
            <h2>
              {{ row.name
              }}<span class="badge" :class="row.active ? 'green' : 'neutral'">{{
                row.active ? "Aktif" : "Nonaktif"
              }}</span>
            </h2>
            <p>{{ row.address || "Alamat belum diisi." }}</p>
            <small>{{ row.phone || "Nomor telepon belum diisi" }}</small>
            <div v-if="closing === row.id" class="confirmation">
              <strong>Tutup outlet {{ row.name }}?</strong>
              <p>
                Riwayatnya tetap tersimpan. Outlet baru bisa diaktifkan lagi
                setelah langganan dibayar dan paketnya cukup.
              </p>
              <p v-if="saveTask.error.value" class="form-error" role="alert">
                {{ saveTask.error.value }}
                <RouterLink
                  :to="{ path: '/shifts', query: { outlet: row.id } }"
                  class="text-link"
                  >Buka shift outlet ini</RouterLink
                >
              </p>
              <div class="form-actions">
                <button
                  class="button secondary"
                  :disabled="saveTask.busy.value"
                  @click="closing = ''"
                >
                  Batal</button
                ><button
                  class="button danger"
                  :disabled="saveTask.busy.value || !session.online"
                  @click="closeOutlet(row)"
                >
                  {{ saveTask.busy.value ? "Menutup…" : "Ya, tutup outlet" }}
                </button>
              </div>
            </div>
          </div>
          <template v-if="session.readOnly"
            ><button
              v-if="
                row.kind === 'outlet' &&
                row.active &&
                activeOutlets > 1 &&
                closing !== row.id
              "
              class="button secondary"
              :aria-label="'Tutup outlet ' + row.name"
              :disabled="!session.online || saveTask.busy.value"
              @click="
                closing = row.id;
                saveTask.error.value = '';
                saveTask.success.value = '';
              "
            >
              Tutup outlet
            </button></template
          ><button
            v-else
            class="button secondary"
            :aria-label="'Edit ' + row.name"
            :disabled="!session.online"
            @click="edit(row)"
          >
            <Pencil :size="16" />Edit
          </button>
        </article>
      </section></AsyncState
    >
    <p class="cm-note">
      <Info :size="16" /><span
        >Outlet memiliki transaksi dan shift kasir sendiri. Drop point adalah
        titik penitipan; transaksinya tetap dicatat pada outlet yang dipilih. Lokasi nonaktif tetap tersimpan dalam riwayat.</span
      >
    </p>
  </div>
</template>
