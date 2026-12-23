<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import { Info, Pencil, Plus } from "lucide-vue-next";
import { backoffice } from "../data/backoffice";
import { listLocations } from "../data/commerce";
import type { Location } from "../domain/commerce";
import { emptySalary, staffRoles } from "../domain/backoffice";
import type { Employee, Salary, StaffRole } from "../domain/backoffice";
import { rupiah } from "../domain/business";
import { useSession } from "../stores/session";
import { useTask } from "../components/state";
import AsyncState from "../components/AsyncState.vue";
import StaffAccess from "../components/StaffAccess.vue";
import "../commerce-management.css";
import "../backoffice.css";
const session = useSession(),
  task = useTask(),
  saveTask = useTask();
const rows = ref<Employee[]>([]),
  salaries = ref<Record<string, Salary>>({}),
  outlets = ref<Location[]>([]);
const search = ref(""),
  role = ref<StaffRole | "">(""),
  editing = ref(false),
  editId = ref<string>();
const form = reactive<Omit<Employee, "id"> & Salary>({
  name: "",
  phone: "",
  roles: [],
  outletId: "",
  active: true,
  ...emptySalary(),
});
const roleLabel = (value: StaffRole) =>
  staffRoles.find((entry) => entry.value === value)!.label;
const placement = (id: string) =>
  outlets.value.find((outlet) => outlet.id === id)?.name || "Semua outlet";
const filtered = computed(() =>
  rows.value.filter(
    (row) =>
      (!role.value || row.roles.includes(role.value)) &&
      `${row.name} ${row.phone}`
        .toLocaleLowerCase("id")
        .includes(search.value.trim().toLocaleLowerCase("id")),
  ),
);
async function load() {
  await task.run(async () => {
    const [people, pay, places] = await Promise.all([
      backoffice().listEmployees(),
      backoffice().listSalaries(),
      listLocations(),
    ]);
    rows.value = people;
    salaries.value = pay;
    outlets.value = places.filter((place) => place.kind === "outlet");
  });
}
function edit(row?: Employee) {
  editId.value = row?.id;
  Object.assign(form, {
    name: row?.name || "",
    phone: row?.phone || "",
    roles: [...(row?.roles || ["teknisi"])],
    outletId: row?.outletId || "",
    active: row?.active ?? true,
    ...((row && salaries.value[row.id]) || emptySalary()),
  });
  saveTask.error.value = "";
  saveTask.success.value = "";
  editing.value = true;
}
async function save() {
  const ok = await saveTask.run(async () => {
    const { base, perItem, percent, ...person } = form;
    await backoffice().saveEmployee(
      { ...person, roles: [...person.roles] },
      { base, perItem, percent },
      editId.value,
    );
    return true;
  }, "Data karyawan tersimpan.");
  if (ok) {
    editing.value = false;
    await load();
  }
}
onMounted(load);
</script>
<template>
  <div class="commerce-page">
    <header class="page-heading">
      <div>
        <h1>Karyawan</h1>
        <p>Siapa bertugas di mana, dan bagaimana gajinya dihitung.</p>
      </div>
      <button class="button" :disabled="!session.online" @click="edit()">
        <Plus :size="18" />Karyawan baru
      </button>
    </header>
    <p v-if="saveTask.success.value" class="success-message" role="status">
      {{ saveTask.success.value }}
    </p>
    <section v-if="editing" class="panel cm-panel cm-editor">
      <div class="cm-panel-heading">
        <h2>{{ editId ? "Ubah " + form.name : "Karyawan baru" }}</h2>
        <button
          class="button quiet"
          :disabled="saveTask.busy.value"
          @click="editing = false"
        >
          Tutup
        </button>
      </div>
      <form class="bo-stack" @submit.prevent="save">
        <div class="form-grid">
          <label
            >Nama<input v-model="form.name" required maxlength="160" /></label
          ><label
            >Nomor WhatsApp (boleh kosong)<input
              v-model="form.phone"
              type="tel"
              maxlength="80" /></label
          ><label class="span-2"
            >Penempatan<select v-model="form.outletId">
              <option value="">Semua outlet</option>
              <option v-for="o in outlets" :key="o.id" :value="o.id">
                {{ o.name }}
              </option>
            </select></label
          >
        </div>
        <fieldset class="bo-checks">
          <legend>Peran, boleh lebih dari satu</legend>
          <label v-for="entry in staffRoles" :key="entry.value"
            ><input
              v-model="form.roles"
              type="checkbox"
              :value="entry.value"
            />
            <div>
              <b>{{ entry.label }}</b
              ><small>{{ entry.hint }}</small>
            </div></label
          >
        </fieldset>
        <div class="form-grid">
          <label class="span-2"
            >Gaji pokok per bulan (Rp)<input
              v-model.number="form.base"
              type="number"
              min="0"
              max="100000000"
              required
              inputmode="numeric" /></label
          ><label
            >Komisi per barang selesai (Rp)<input
              v-model.number="form.perItem"
              type="number"
              min="0"
              max="100000000"
              required
              inputmode="numeric" /></label
          ><label
            >Komisi dari harga barang (%)<input
              v-model.number="form.percent"
              type="number"
              min="0"
              max="100"
              required
              inputmode="numeric" /></label
          ><label class="check-label span-2"
            ><input v-model="form.active" type="checkbox" />Masih bekerja di
            sini</label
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
            {{ saveTask.busy.value ? "Menyimpan…" : "Simpan karyawan" }}
          </button>
        </div>
      </form>
    </section>
    <StaffAccess :employees="rows" />
    <section class="panel">
      <div class="bo-tools">
        <input
          v-model="search"
          type="search"
          aria-label="Cari karyawan"
          placeholder="Nama atau nomor"
        /><select v-model="role" aria-label="Saring peran">
          <option value="">Semua peran</option>
          <option
            v-for="entry in staffRoles"
            :key="entry.value"
            :value="entry.value"
          >
            {{ entry.label }}
          </option>
        </select>
      </div>
      <AsyncState
        :loading="task.busy.value"
        :error="task.error.value"
        :empty="!filtered.length"
        :empty-title="rows.length ? 'Tidak ada yang cocok' : 'Belum ada karyawan'"
        empty-text="Tambahkan nama tim supaya pekerjaan bisa dibagi dan komisinya terhitung."
        @retry="load"
        ><table class="bo-table bo-cards">
          <thead>
            <tr>
              <th>Nama</th>
              <th>Peran</th>
              <th>Penempatan</th>
              <th>Gaji pokok</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in filtered" :key="row.id">
              <td>
                <div>
                  <strong>{{ row.name }}</strong
                  ><small>{{ row.phone || "Nomor belum diisi" }}</small>
                </div>
              </td>
              <td data-label="Peran">
                <div class="bo-badges">
                  <span
                    v-for="value in row.roles"
                    :key="value"
                    class="badge neutral"
                    >{{ roleLabel(value) }}</span
                  >
                </div>
              </td>
              <td data-label="Penempatan">{{ placement(row.outletId) }}</td>
              <td data-label="Gaji pokok">
                {{ rupiah(salaries[row.id]?.base || 0) }}
              </td>
              <td data-label="Status">
                <span class="badge" :class="row.active ? 'green' : 'neutral'">{{
                  row.active ? "Aktif" : "Nonaktif"
                }}</span>
              </td>
              <td class="act">
                <button
                  class="icon-button"
                  :aria-label="'Ubah ' + row.name"
                  :disabled="!session.online"
                  @click="edit(row)"
                >
                  <Pencil :size="16" />
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </AsyncState>
    </section>
    <p class="cm-note">
      <Info :size="16" /><span
        >Daftar karyawan dipakai untuk pembagian kerja dan gaji. Untuk membuka
        kasir, karyawan perlu diundang di Akses masuk. Gaji hanya terlihat oleh
        pemilik toko.</span
      >
    </p>
  </div>
</template>
