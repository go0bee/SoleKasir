<script setup lang="ts">
// Membership dan poin di profil pelanggan, termasuk penjualan paket.
import { computed, onMounted, reactive, ref } from "vue";
import { Timestamp } from "firebase/firestore";
import { backoffice } from "../data/backoffice";
import {
  collectPosOrder,
  createPosOrder,
  getOpenShift,
  listLocations,
  setPosStatus,
} from "../data/commerce";
import { emptyDiscount, paymentMethods } from "../domain/commerce";
import type { Location, PosMethod } from "../domain/commerce";
import { memberActive } from "../domain/backoffice";
import type {
  Membership,
  MemberPlan,
  PointBalance,
} from "../domain/backoffice";
import type { Customer } from "../domain/types";
import { dateTime, rupiah } from "../domain/business";
import { useSession } from "../stores/session";
import { useTask } from "./state";
import AsyncState from "./AsyncState.vue";
import { vDialogFocus } from "./commerce-dialog";
import "../backoffice.css";
const props = defineProps<{ customer: Customer }>();
const emit = defineEmits<{ sold: [] }>();
const session = useSession(),
  task = useTask(),
  saveTask = useTask();
const member = ref<Membership | null>(null),
  points = ref<PointBalance | null>(null),
  plans = ref<MemberPlan[]>([]),
  outlets = ref<Location[]>([]),
  open = ref(false),
  operationId = ref("");
const form = reactive<{ planId: string; outletId: string; method: PosMethod }>({
  planId: "",
  outletId: "",
  method: "qris",
});
const plan = computed(() => plans.value.find((p) => p.id === form.planId));
const active = computed(() => memberActive(member.value));
const load = () =>
  task.run(async () => {
    const [current, balance, offers, places] = await Promise.all([
      backoffice().getMembership(props.customer.id),
      backoffice().getPoints(props.customer.id),
      backoffice().listMemberPlans(),
      listLocations(),
    ]);
    member.value = current;
    points.value = balance;
    plans.value = offers.filter((offer) => offer.active);
    outlets.value = places.filter((p) => p.kind === "outlet" && p.active);
  });
function start() {
  form.planId = plans.value[0]?.id || "";
  form.outletId ||= outlets.value[0]?.id || "";
  operationId.value = crypto.randomUUID();
  dueAt = Timestamp.fromMillis(Date.now() + 3600000);
  saveTask.error.value = "";
  open.value = true;
}
// Tetap selama jendela terbuka, supaya percobaan ulang dikenali sebagai order yang sama.
let dueAt = Timestamp.now();
async function sell() {
  const ok = await saveTask.run(async () => {
    const chosen = plan.value;
    if (!chosen) throw new Error("Pilih paket member.");
    if (
      form.method === "tunai" &&
      chosen.price &&
      !(await getOpenShift(form.outletId))
    )
      throw new Error("Buka shift kasir outlet ini sebelum menerima tunai.");
    // Dijual sebagai order biasa, jadi uangnya masuk shift dan laporan.
    const id = await createPosOrder(
      {
        customer: props.customer,
        lines: [
          {
            id: chosen.id,
            kind: "product",
            name: `Member ${chosen.name}`.slice(0, 160),
            quantity: 1,
            serviceIds: [],
            serviceNames: [],
            unitPrice: chosen.price,
            unitCost: 0,
            notes: "",
          },
        ],
        outletId: form.outletId,
        channel: "outlet",
        dropPointId: "",
        deliveryAddress: "",
        deliveryFee: 0,
        dueAt,
        discountInput: emptyDiscount(),
        notes: "",
        initialPayment: chosen.price,
        method: form.method,
        tendered: chosen.price,
      },
      operationId.value,
    );
    await backoffice().activateMembership(id);
    await setPosStatus(id, "done").catch(() => undefined);
    await collectPosOrder(id).catch(() => undefined);
    return true;
  }, "Membership aktif.");
  if (ok) {
    open.value = false;
    await load();
    emit("sold");
  }
}
onMounted(load);
</script>
<template>
  <section class="panel">
    <div class="panel-heading">
      <h2>Member & poin</h2>
      <button
        v-if="!active && plans.length && outlets.length"
        type="button"
        class="button secondary"
        :disabled="!session.online"
        @click="start"
      >
        Jual membership
      </button>
    </div>
    <p v-if="saveTask.success.value" class="success-message" role="status">
      {{ saveTask.success.value }}
    </p>
    <AsyncState
      :loading="task.busy.value"
      :error="task.error.value"
      @retry="load"
      ><dl class="bo-tiles member-tiles">
        <div>
          <dt>Member</dt>
          <dd>{{ active ? member!.planName : "Bukan member" }}</dd>
          <small v-if="member"
            >{{ active ? "Sampai" : "Habis" }}
            {{ dateTime(member.endsAt).split(",")[0] }}</small
          >
        </div>
        <div>
          <dt>Saldo poin</dt>
          <dd>{{ points?.balance || 0 }}</dd>
          <small>Bisa ditukar di kasir</small>
        </div>
        <div>
          <dt>Pernah ditukar</dt>
          <dd>{{ points?.redeemed || 0 }}</dd>
          <small>dari {{ points?.earned || 0 }} poin</small>
        </div>
      </dl></AsyncState
    >
    <div
      v-if="open"
      class="modal-backdrop"
      @keydown.esc="!saveTask.busy.value && (open = false)"
    >
      <form
        v-dialog-focus
        class="modal-panel bo-stack"
        role="dialog"
        aria-modal="true"
        aria-labelledby="member-judul"
        @submit.prevent="sell"
      >
        <h2 id="member-judul">Jual membership ke {{ customer.name }}</h2>
        <label
          >Paket<select v-model="form.planId">
            <option v-for="p in plans" :key="p.id" :value="p.id">
              {{ p.name }} · {{ rupiah(p.price) }}
            </option>
          </select></label
        ><label
          >Outlet<select v-model="form.outletId">
            <option v-for="o in outlets" :key="o.id" :value="o.id">
              {{ o.name }}
            </option>
          </select></label
        ><label
          >Cara bayar<select v-model="form.method">
            <option v-for="m in paymentMethods" :key="m.value" :value="m.value">
              {{ m.label }}
            </option>
          </select></label
        >
        <p v-if="plan">
          Terima {{ rupiah(plan.price) }} sekarang. Potongan
          {{ plan.kind === "percent" ? plan.value + "%" : rupiah(plan.value) }}
          tiap order selama {{ plan.days }} hari.
        </p>
        <p v-if="saveTask.error.value" class="notice" role="alert">
          {{ saveTask.error.value }}
        </p>
        <div class="form-actions">
          <button
            type="button"
            class="button secondary"
            :disabled="saveTask.busy.value"
            @click="open = false"
          >
            Batal</button
          ><button class="button" :disabled="saveTask.busy.value">
            {{ saveTask.busy.value ? "Menyimpan…" : "Uang sudah diterima" }}
          </button>
        </div>
      </form>
    </div>
  </section>
</template>
<style scoped>
.member-tiles {
  margin: 0;
  padding: 0 24px 24px;
}
.panel > .success-message {
  margin: 0 24px 16px;
}
</style>
