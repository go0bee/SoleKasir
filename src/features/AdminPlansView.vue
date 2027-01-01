<script setup lang="ts">
import { onMounted, reactive, ref } from "vue";
import { Pencil, Plus } from "lucide-vue-next";
import {
  getBillingSettings,
  listPlans,
  saveBillingSettings,
  savePlan,
} from "../data/billing";
import { featureLabels, methodCodes, outletLimit } from "../domain/billing";
import type { PlatformPlan } from "../domain/billing";
import { planFeatures } from "../domain/subscriptions";
import type { PlanFeature } from "../domain/subscriptions";
import { rupiah } from "../domain/business";
import { useSession } from "../stores/session";
import { useTask } from "../components/state";
import AdminShell from "../components/AdminShell.vue";
import AsyncState from "../components/AsyncState.vue";
const session = useSession(),
  task = useTask(),
  planTask = useTask(),
  rulesTask = useTask();
const plans = ref<PlatformPlan[]>([]),
  editing = ref(false),
  editId = ref("");
// Kolom angka yang dikosongkan berisi "", artinya tidak dijual atau tanpa batas.
const form = reactive({
  code: "",
  name: "",
  description: "",
  priceMonth: 0 as number | "",
  priceYear: "" as number | "",
  maxOutlets: "" as number | "",
  features: [] as PlanFeature[],
  active: true,
  sortOrder: 0 as number | "",
});
const rules = reactive({
  trialPlanId: "",
  trialDays: 1,
  graceDays: 0,
  monthMethods: "",
  yearMethods: "",
});
async function load() {
  await task.run(async () => {
    const [list, settings] = await Promise.all([
      listPlans(),
      getBillingSettings(),
    ]);
    plans.value = list;
    fillRules(settings);
  });
}
function fillRules(settings: Awaited<ReturnType<typeof getBillingSettings>>) {
  Object.assign(rules, {
    ...settings,
    monthMethods: settings.monthMethods.join(", "),
    yearMethods: settings.yearMethods.join(", "),
  });
}
function edit(plan?: PlatformPlan) {
  editId.value = plan?.id || "";
  Object.assign(form, {
    code: plan?.code || "",
    name: plan?.name || "",
    description: plan?.description || "",
    priceMonth: plan?.priceMonth ?? "",
    priceYear: plan?.priceYear ?? "",
    maxOutlets: plan?.maxOutlets ?? "",
    features: [...(plan?.features || [])],
    active: plan?.active ?? true,
    sortOrder: plan?.sortOrder ?? plans.value.length + 1,
  });
  planTask.error.value = "";
  planTask.success.value = "";
  editing.value = true;
}
async function submitPlan() {
  const ok = await planTask.run(async () => {
    await savePlan(
      {
        name: form.name,
        description: form.description,
        priceMonth: Number(form.priceMonth),
        priceYear: form.priceYear === "" ? null : form.priceYear,
        maxOutlets: form.maxOutlets === "" ? null : form.maxOutlets,
        features: form.features,
        active: form.active,
        sortOrder: Number(form.sortOrder),
      },
      editId.value,
      form.code.trim(),
    );
    return true;
  }, "Paket tersimpan.");
  if (!ok) return;
  editing.value = false;
  // Aturan di bawah bisa sedang diketik, jadi hanya daftar paket yang dimuat ulang.
  await task.run(async () => {
    plans.value = await listPlans();
  });
}
const submitRules = () =>
  rulesTask.run(async () => {
    fillRules(
      await saveBillingSettings({
        trialPlanId: rules.trialPlanId,
        trialDays: rules.trialDays,
        graceDays: rules.graceDays,
        monthMethods: methodCodes(rules.monthMethods),
        yearMethods: methodCodes(rules.yearMethods),
      }),
    );
  }, "Aturan langganan tersimpan.");
const contents = (plan: PlatformPlan) =>
  plan.features.map((feature) => featureLabels[feature]).join(", ") ||
  "Tanpa fitur tambahan";
onMounted(load);
</script>
<template>
  <AdminShell>
    <div class="commerce-page">
      <header class="page-heading">
        <div>
          <h1>Paket & aturan langganan</h1>
          <p>Harga, isi paket, masa coba, dan masa tenggang semua toko.</p>
        </div>
        <button
          class="button"
          :disabled="!session.online || planTask.busy.value"
          @click="edit()"
        >
          <Plus :size="18" />Paket baru
        </button>
      </header>
      <p v-if="planTask.success.value" class="success-message" role="status">
        {{ planTask.success.value }}
      </p>
      <section v-if="editing" class="panel cm-panel cm-editor">
        <div class="cm-panel-heading">
          <h2>{{ editId ? "Ubah paket " + form.code : "Paket baru" }}</h2>
          <button
            class="button quiet"
            :disabled="planTask.busy.value"
            @click="editing = false"
          >
            Tutup
          </button>
        </div>
        <form class="bo-stack" @submit.prevent="submitPlan">
          <div class="form-grid">
            <label v-if="!editId"
              >Kode<input
                v-model="form.code"
                required
                maxlength="40"
                pattern="[a-z0-9][a-z0-9\-]*"
                placeholder="misalnya basic"
                autocapitalize="none" /><span class="field-help"
                >Huruf kecil, angka, dan tanda hubung. Tidak bisa diubah
                nanti.</span
              ></label
            ><label
              >Nama paket<input v-model="form.name" required maxlength="60" /></label
            ><label
              >Harga per bulan (Rp)<input
                v-model.number="form.priceMonth"
                type="number"
                min="10000"
                max="10000000"
                required
                inputmode="numeric" /></label
            ><label
              >Harga per tahun (Rp)<input
                v-model.number="form.priceYear"
                type="number"
                min="10000"
                max="10000000"
                inputmode="numeric" /><span class="field-help"
                >Kosongkan bila tidak dijual per tahun.</span
              ></label
            ><label
              >Batas outlet aktif<input
                v-model.number="form.maxOutlets"
                type="number"
                min="1"
                max="100000"
                inputmode="numeric" /><span class="field-help"
                >Kosongkan bila tanpa batas.</span
              ></label
            ><label
              >Urutan tampil<input
                v-model.number="form.sortOrder"
                type="number"
                min="0"
                max="1000"
                required
                inputmode="numeric" /></label
            ><label class="span-2"
              >Keterangan (opsional)<textarea
                v-model="form.description"
                maxlength="500"
              />
            </label>
          </div>
          <fieldset class="bo-checks">
            <legend>Fitur tambahan dalam paket</legend>
            <label v-for="feature in planFeatures" :key="feature"
              ><input
                v-model="form.features"
                type="checkbox"
                :value="feature"
              /><b>{{ featureLabels[feature] }}</b></label
            >
          </fieldset>
          <label class="check-label"
            ><input v-model="form.active" type="checkbox" />Dijual kepada
            toko</label
          >
          <p v-if="editId" class="field-help">
            Harga baru berlaku untuk tagihan berikutnya. Fitur dan batas outlet
            langsung berlaku untuk semua toko di paket ini.
          </p>
          <p v-if="planTask.error.value" class="form-error" role="alert">
            {{ planTask.error.value }}
          </p>
          <div class="form-actions">
            <button
              class="button"
              :disabled="planTask.busy.value || !session.online"
            >
              {{ planTask.busy.value ? "Menyimpan…" : "Simpan paket" }}
            </button>
          </div>
        </form>
      </section>
      <AsyncState
        :loading="task.busy.value && !plans.length"
        :error="task.error.value"
        @retry="load"
      >
        <section class="panel">
          <div class="bo-scroll">
            <table class="bo-table bo-cards">
              <thead>
                <tr>
                  <th>Paket</th>
                  <th class="num">Per bulan</th>
                  <th class="num">Per tahun</th>
                  <th>Isi</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="plan in plans" :key="plan.id">
                  <td>
                    <div>
                      <strong>{{ plan.name }}</strong
                      ><small>{{ plan.code }}</small>
                    </div>
                  </td>
                  <td class="num" data-label="Per bulan">
                    {{ rupiah(plan.priceMonth) }}
                  </td>
                  <td class="num" data-label="Per tahun">
                    {{
                      plan.priceYear === null
                        ? "Tidak dijual"
                        : rupiah(plan.priceYear)
                    }}
                  </td>
                  <td data-label="Isi">
                    <div>
                      {{ outletLimit(plan.maxOutlets)
                      }}<small>{{
                        contents(plan)
                      }}</small>
                    </div>
                  </td>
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
                      :disabled="!session.online || planTask.busy.value"
                      @click="edit(plan)"
                    >
                      <Pencil :size="16" />
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
        <section class="panel cm-panel">
          <div class="cm-panel-heading"><h2>Aturan langganan</h2></div>
          <form class="bo-stack" @submit.prevent="submitRules">
            <div class="form-grid">
              <label
                >Paket selama masa coba<select
                  v-model="rules.trialPlanId"
                  required
                >
                  <option v-for="plan in plans" :key="plan.id" :value="plan.id">
                    {{ plan.name }}
                  </option>
                </select></label
              ><label
                >Lama masa coba (hari)<input
                  v-model.number="rules.trialDays"
                  type="number"
                  min="1"
                  max="365"
                  required
                  inputmode="numeric" /><span class="field-help"
                  >Berlaku untuk toko yang disetujui berikutnya.</span
                ></label
              ><label
                >Masa tenggang (hari)<input
                  v-model.number="rules.graceDays"
                  type="number"
                  min="0"
                  max="90"
                  required
                  inputmode="numeric" /><span class="field-help"
                  >Langsung berlaku untuk semua toko. Sesudahnya data toko hanya
                  bisa dilihat.</span
                ></label
              ><label
                >Metode bayar bulanan<input
                  v-model="rules.monthMethods"
                  maxlength="800"
                  placeholder="qris, va_bri"
                  autocapitalize="none" /></label
              ><label
                >Metode bayar tahunan<input
                  v-model="rules.yearMethods"
                  maxlength="800"
                  placeholder="qris, va_bri"
                  autocapitalize="none"
              /></label>
            </div>
            <p class="field-help">
              Isi kode metode Fintar dan pisahkan dengan koma. Kosongkan untuk
              memakai semua metode yang aktif di akun Fintar.
            </p>
            <p v-if="rulesTask.error.value" class="form-error" role="alert">
              {{ rulesTask.error.value }}
            </p>
            <p
              v-if="rulesTask.success.value"
              class="success-message"
              role="status"
            >
              {{ rulesTask.success.value }}
            </p>
            <div class="form-actions">
              <button
                class="button"
                :disabled="rulesTask.busy.value || !session.online"
              >
                {{ rulesTask.busy.value ? "Menyimpan…" : "Simpan aturan" }}
              </button>
            </div>
          </form>
        </section>
      </AsyncState>
    </div>
  </AdminShell>
</template>
