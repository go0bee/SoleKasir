<script setup lang="ts">
import { onMounted, reactive, ref } from "vue";
import { Info, Pencil, Plus } from "lucide-vue-next";
import {
  endMembership,
  getPointRules,
  listMemberPlans,
  listMemberships,
  listPoints,
  saveMemberPlan,
  savePointRules,
} from "../data/backoffice";
import type {
  CustomerMembership,
  MemberPlan,
  PointBalance,
  PointRules,
} from "../domain/backoffice";
import { dateTime, rupiah } from "../domain/business";
import { useSession } from "../stores/session";
import { useTask } from "../components/state";
import PlanFeatureNotice from "../components/PlanFeatureNotice.vue";
import AsyncState from "../components/AsyncState.vue";
import "../commerce-management.css";
import "../backoffice.css";
const session = useSession(),
  task = useTask(),
  saveTask = useTask();
const tab = ref<"points" | "members" | "plans">("points"),
  points = ref<PointBalance[]>([]),
  members = ref<CustomerMembership[]>([]),
  plans = ref<MemberPlan[]>([]);
const rate = reactive<PointRules>({ active: false, spend: 10000, value: 100 });
const editing = ref(false),
  editId = ref<string>(),
  ending = ref("");
const form = reactive<Omit<MemberPlan, "id">>({
  name: "",
  days: 30,
  price: 0,
  kind: "percent",
  value: 10,
  active: true,
});
const benefit = (plan: Pick<MemberPlan, "kind" | "value">) =>
  plan.kind === "percent" ? `${plan.value}%` : rupiah(plan.value);
const day = (value: CustomerMembership["endsAt"]) => dateTime(value).split(",")[0];
async function load() {
  await task.run(async () => {
    const [settings, balances, active, offers] = await Promise.all([
      getPointRules(),
      listPoints(),
      listMemberships(),
      listMemberPlans(),
    ]);
    Object.assign(rate, settings);
    points.value = balances;
    members.value = active;
    plans.value = offers;
  });
}
function edit(plan?: MemberPlan) {
  editId.value = plan?.id;
  Object.assign(form, {
    name: plan?.name || "",
    days: plan?.days || 30,
    price: plan?.price || 0,
    kind: plan?.kind || "percent",
    value: plan?.value || 10,
    active: plan?.active ?? true,
  });
  saveTask.error.value = "";
  saveTask.success.value = "";
  editing.value = true;
}
const saveRate = () =>
  saveTask.run(
    () => savePointRules({ ...rate }),
    rate.active ? "Aturan poin tersimpan." : "Program poin dimatikan.",
  );
async function savePlan() {
  const ok = await saveTask.run(async () => {
    await saveMemberPlan({ ...form }, editId.value);
    return true;
  }, "Paket member tersimpan.");
  if (ok) {
    editing.value = false;
    await load();
  }
}
async function end(id: string) {
  const ok = await saveTask.run(async () => {
    await endMembership(id);
    return true;
  }, "Membership dihentikan.");
  ending.value = "";
  if (ok) await load();
}
onMounted(load);
</script>
<template>
  <div class="commerce-page">
    <header class="page-heading">
      <div>
        <h1>Member & poin</h1>
        <p>Alasan supaya pelanggan kembali membawa sepatu berikutnya.</p>
      </div>
      <button
        v-if="tab === 'plans'"
        class="button"
        :disabled="!session.online || !session.hasFeature('loyalty')"
        @click="edit()"
      >
        <Plus :size="18" />Paket baru
      </button>
    </header>
    <PlanFeatureNotice feature="loyalty"
      >Poin dan membership yang sudah ada tetap bisa dipakai, tetapi poin baru
      tidak bertambah dan paket tidak bisa dijual.</PlanFeatureNotice
    >
    <p v-if="saveTask.success.value" class="success-message" role="status">
      {{ saveTask.success.value }}
    </p>
    <p v-if="saveTask.error.value && !editing" class="notice" role="alert">
      {{ saveTask.error.value }}
    </p>
    <div class="cm-tabs" role="group" aria-label="Bagian member">
      <button :aria-pressed="tab === 'points'" @click="tab = 'points'">
        Poin</button
      ><button :aria-pressed="tab === 'members'" @click="tab = 'members'">
        Member</button
      ><button :aria-pressed="tab === 'plans'" @click="tab = 'plans'">
        Paket
      </button>
    </div>
    <AsyncState
      :loading="task.busy.value"
      :error="task.error.value"
      @retry="load"
    >
      <template v-if="tab === 'points'">
        <section class="panel cm-panel">
          <form class="bo-stack" @submit.prevent="saveRate">
            <label class="check-label"
              ><input v-model="rate.active" type="checkbox" />Pelanggan
              mengumpulkan poin</label
            >
            <div class="form-grid">
              <label
                >Belanja untuk 1 poin (Rp)<input
                  v-model.number="rate.spend"
                  type="number"
                  min="1"
                  max="100000000"
                  required
                  inputmode="numeric" /></label
              ><label
                >Nilai 1 poin saat ditukar (Rp)<input
                  v-model.number="rate.value"
                  type="number"
                  min="1"
                  max="100000000"
                  required
                  inputmode="numeric"
              /></label>
            </div>
            <p class="field-help">
              Belanja {{ rupiah(100000) }} memberi
              {{ rate.spend > 0 ? Math.floor(100000 / rate.spend) : 0 }} poin,
              setara
              {{
                rupiah(
                  rate.spend > 0
                    ? Math.floor(100000 / rate.spend) * (rate.value || 0)
                    : 0,
                )
              }}.
            </p>
            <div class="form-actions">
              <button
                class="button"
                :disabled="
                  saveTask.busy.value ||
                  !session.online ||
                  !session.hasFeature('loyalty')
                "
              >
                {{ saveTask.busy.value ? "Menyimpan…" : "Simpan aturan" }}
              </button>
            </div>
          </form>
        </section>
        <section class="panel">
          <AsyncState
            :empty="!points.length"
            empty-title="Belum ada poin"
            empty-text="Poin pertama masuk saat pelanggan mengambil barang yang sudah lunas."
            ><table class="bo-table bo-cards">
              <thead>
                <tr>
                  <th>Pelanggan</th>
                  <th class="num">Saldo</th>
                  <th class="num">Pernah didapat</th>
                  <th class="num">Sudah ditukar</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in points" :key="row.customerId">
                  <td>
                    <RouterLink :to="'/customers/' + row.customerId" class="text-link">{{
                      row.customerName
                    }}</RouterLink>
                  </td>
                  <td class="num" data-label="Saldo">
                    <strong>{{ row.balance }}</strong>
                  </td>
                  <td class="num" data-label="Didapat">{{ row.earned }}</td>
                  <td class="num" data-label="Ditukar">{{ row.redeemed }}</td>
                </tr>
              </tbody>
            </table></AsyncState
          >
        </section>
      </template>
      <section v-else-if="tab === 'members'" class="panel">
        <AsyncState
          :empty="!members.length"
          empty-title="Belum ada member"
          empty-text="Buka profil pelanggan, lalu pilih Jual membership."
          ><table class="bo-table bo-cards">
            <thead>
              <tr>
                <th>Pelanggan</th>
                <th>Paket</th>
                <th>Mulai</th>
                <th>Berakhir</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in members" :key="row.customerId">
                <td>
                  <RouterLink :to="'/customers/' + row.customerId" class="text-link">{{
                    row.customerName
                  }}</RouterLink>
                </td>
                <td data-label="Paket">
                  {{ row.planName }} · {{ benefit(row) }}
                </td>
                <td data-label="Mulai">{{ day(row.startsAt) }}</td>
                <td data-label="Berakhir">{{ day(row.endsAt) }}</td>
                <td data-label="Status">
                  <span
                    class="badge"
                    :class="row.active ? 'green' : 'neutral'"
                    >{{ row.active ? "Aktif" : "Habis" }}</span
                  >
                </td>
                <td class="act">
                  <button
                    v-if="row.active"
                    class="button secondary"
                    :disabled="saveTask.busy.value || !session.online"
                    @click="ending === row.customerId ? end(row.customerId) : (ending = row.customerId)"
                  >
                    {{ ending === row.customerId ? "Ya, hentikan" : "Hentikan" }}
                  </button>
                </td>
              </tr>
            </tbody>
          </table></AsyncState
        >
      </section>
      <template v-else>
        <section v-if="editing" class="panel cm-panel cm-editor">
          <div class="cm-panel-heading">
            <h2>{{ editId ? "Ubah paket" : "Paket member baru" }}</h2>
            <button class="button quiet" @click="editing = false">Tutup</button>
          </div>
          <form class="bo-stack" @submit.prevent="savePlan">
            <div class="form-grid">
              <label
                >Nama paket<input
                  v-model="form.name"
                  required
                  maxlength="160"
                  placeholder="Misalnya Langganan bulanan" /></label
              ><label
                >Harga (Rp)<input
                  v-model.number="form.price"
                  type="number"
                  min="0"
                  max="100000000"
                  required
                  inputmode="numeric" /></label
              ><label
                >Masa aktif (hari)<input
                  v-model.number="form.days"
                  type="number"
                  min="1"
                  max="730"
                  required
                  inputmode="numeric" /></label
              ><label
                >Jenis potongan<select v-model="form.kind">
                  <option value="percent">Persen</option>
                  <option value="fixed">Rupiah</option>
                </select></label
              ><label
                >Potongan tiap order<input
                  v-model.number="form.value"
                  type="number"
                  min="1"
                  :max="form.kind === 'percent' ? 100 : 100000000"
                  required
                  inputmode="numeric" /></label
              ><label class="check-label span-2"
                ><input v-model="form.active" type="checkbox" />Masih
                dijual</label
              >
            </div>
            <p v-if="saveTask.error.value" class="form-error" role="alert">
              {{ saveTask.error.value }}
            </p>
            <div class="form-actions">
              <button
                class="button"
                :disabled="saveTask.busy.value || !session.online"
              >
                {{ saveTask.busy.value ? "Menyimpan…" : "Simpan paket" }}
              </button>
            </div>
          </form>
        </section>
        <section class="panel">
          <AsyncState
            :empty="!plans.length"
            empty-title="Belum ada paket"
            empty-text="Contoh: Rp75.000 untuk potongan 10% selama 30 hari."
            ><table class="bo-table bo-cards">
              <thead>
                <tr>
                  <th>Paket</th>
                  <th class="num">Harga</th>
                  <th>Masa aktif</th>
                  <th>Potongan</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="plan in plans" :key="plan.id">
                  <td>
                    <strong>{{ plan.name }}</strong>
                  </td>
                  <td class="num" data-label="Harga">
                    {{ rupiah(plan.price) }}
                  </td>
                  <td data-label="Masa aktif">{{ plan.days }} hari</td>
                  <td data-label="Potongan">{{ benefit(plan) }}</td>
                  <td data-label="Status">
                    <span
                      class="badge"
                      :class="plan.active ? 'green' : 'neutral'"
                      >{{ plan.active ? "Dijual" : "Disimpan" }}</span
                    >
                  </td>
                  <td class="act">
                    <button
                      class="icon-button"
                      :aria-label="'Ubah ' + plan.name"
                      :disabled="!session.online"
                      @click="edit(plan)"
                    >
                      <Pencil :size="16" />
                    </button>
                  </td>
                </tr>
              </tbody>
            </table></AsyncState
          >
        </section>
      </template>
    </AsyncState>
    <p class="cm-note">
      <Info :size="16" /><span
        >Satu order memakai satu potongan: member, poin, atau promo. Poin tidak
        punya masa kedaluwarsa. Harga paket yang diubah berlaku untuk pembelian
        berikutnya.</span
      >
    </p>
  </div>
</template>
