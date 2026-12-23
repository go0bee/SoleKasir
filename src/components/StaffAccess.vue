<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { Copy, MessageCircle, UserPlus } from "lucide-vue-next";
import { staffAccess } from "../data/staff-access";
import { accessState } from "../domain/staff-access";
import type { StaffInvite, StaffMember } from "../domain/staff-access";
import type { Employee } from "../domain/backoffice";
import { dateTime } from "../domain/business";
import { useSession } from "../stores/session";
import { useSettings, useTask } from "./state";
import AsyncState from "./AsyncState.vue";
const props = defineProps<{ employees: Employee[] }>();
const session = useSession(),
  settings = useSettings(),
  task = useTask(),
  action = useTask();
const members = ref<StaffMember[]>([]),
  invites = ref<StaffInvite[]>([]),
  creating = ref(false),
  name = ref(""),
  employeeId = ref(""),
  confirming = ref(""),
  copied = ref("");
const inviteOf = (member: StaffMember) =>
  invites.value.find((entry) => entry.id === member.inviteId);
const people = computed(() =>
  members.value.map((member) => ({
    ...member,
    state: accessState(member, invites.value),
    invite: inviteOf(member),
  })),
);
const waiting = computed(() =>
  people.value.filter((entry) => entry.state === "waiting"),
);
const settled = computed(() =>
  people.value.filter((entry) => entry.state !== "waiting"),
);
const openInvites = computed(() =>
  invites.value.filter(
    (entry) =>
      entry.status === "open" && entry.expiresAt.toMillis() > Date.now(),
  ),
);
const label = {
  active: "Aktif",
  inactive: "Nonaktif",
  rejected: "Ditolak",
  waiting: "Menunggu",
};
const joinUrl = (token: string) =>
  new URL(`/join/${session.activeStoreId}/${token}`, window.location.origin)
    .href;
const shareUrl = (entry: StaffInvite) =>
  `https://wa.me/?text=${encodeURIComponent(
    `Halo ${entry.name}, ini undangan kasir ${settings.value.name}. Masuk dengan akun Anda sendiri, lalu tekan Gabung: ${joinUrl(entry.id)}`,
  )}`;
async function load() {
  await task.run(async () => {
    const access = staffAccess();
    [members.value, invites.value] = await Promise.all([
      access.listMembers(),
      access.listInvites(),
    ]);
  });
}
function startInvite() {
  creating.value = true;
  name.value = "";
  employeeId.value = "";
  action.error.value = "";
  action.success.value = "";
}
function pickEmployee() {
  const person = props.employees.find((entry) => entry.id === employeeId.value);
  if (person) name.value = person.name;
}
async function run(job: () => Promise<unknown>, done: string) {
  copied.value = "";
  const ok = await action.run(async () => {
    await job();
    return true;
  }, done);
  if (ok) {
    creating.value = false;
    confirming.value = "";
    await load();
  }
}
const invitePerson = () =>
  run(
    () => staffAccess().createInvite(name.value, employeeId.value),
    "Undangan siap. Kirim tautannya langsung kepada kasir.",
  );
const revoke = (entry: StaffInvite) =>
  run(() => staffAccess().revokeInvite(entry.id), "Undangan dicabut.");
const reject = (entry: StaffInvite) =>
  run(
    () => staffAccess().rejectInvite(entry.id),
    "Ditolak. Akun itu tidak mendapat akses.",
  );
const setActive = (member: StaffMember, active: boolean) =>
  run(
    () => staffAccess().setActive(member.id, active),
    active
      ? `${member.name} sudah bisa memakai kasir.`
      : `Akses ${member.name} dimatikan.`,
  );
async function copy(entry: StaffInvite) {
  try {
    await navigator.clipboard.writeText(joinUrl(entry.id));
    copied.value = "Tautan undangan sudah disalin.";
  } catch {
    copied.value = "Pilih dan salin tautan pada kolomnya.";
  }
}
onMounted(load);
</script>
<template>
  <section class="panel staff-access" aria-labelledby="akses-masuk">
    <div class="panel-heading">
      <div>
        <h2 id="akses-masuk">Akses masuk</h2>
        <p>Siapa yang boleh membuka kasir toko ini dengan akunnya sendiri.</p>
      </div>
      <button
        class="button secondary"
        :disabled="!session.online || action.busy.value"
        @click="startInvite"
      >
        <UserPlus :size="17" />Undang kasir
      </button>
    </div>
    <form v-if="creating" class="bo-stack" @submit.prevent="invitePerson">
      <div class="form-grid">
        <label v-if="employees.length"
          >Dari daftar karyawan<select
            v-model="employeeId"
            @change="pickEmployee"
          >
            <option value="">Tidak dari daftar</option>
            <option
              v-for="person in employees.filter((entry) => entry.active)"
              :key="person.id"
              :value="person.id"
            >
              {{ person.name }}
            </option>
          </select></label
        ><label
          >Nama kasir<input v-model="name" required maxlength="160"
        /></label>
      </div>
      <p class="field-help">
        Tautan berlaku 23 jam dan hanya untuk satu orang. Kasir baru bisa masuk
        setelah Anda mengaktifkannya di sini.
      </p>
      <div class="form-actions">
        <button
          type="button"
          class="button secondary"
          :disabled="action.busy.value"
          @click="creating = false"
        >
          Batal</button
        ><button
          class="button"
          :disabled="action.busy.value || !session.online"
        >
          {{ action.busy.value ? "Menyimpan…" : "Buat undangan" }}
        </button>
      </div>
    </form>
    <p v-if="action.error.value" class="form-error" role="alert">
      {{ action.error.value }}
    </p>
    <p v-if="action.success.value" class="success-message" role="status">
      {{ action.success.value }}
    </p>
    <AsyncState
      :loading="task.busy.value && !members.length"
      :error="task.error.value"
      @retry="load"
    >
      <div v-if="waiting.length" class="staff-group">
        <h3>Menunggu persetujuan Anda</h3>
        <article v-for="entry in waiting" :key="entry.id" class="staff-row">
          <div>
            <strong>{{ entry.name }}</strong>
            <p>
              {{ entry.invite?.claimedContact }}
              <span
                class="badge"
                :class="{ green: entry.invite?.claimedVerified }"
                >{{
                  entry.invite?.claimedVerified
                    ? "Kontak terverifikasi"
                    : "Belum terverifikasi"
                }}</span
              >
            </p>
            <small
              >Bergabung {{ dateTime(entry.invite?.claimedAt ?? undefined) }}.
              Tanyakan langsung kepada {{ entry.name }} apakah kontak ini
              miliknya.</small
            >
          </div>
          <div class="staff-actions">
            <button
              class="button"
              :disabled="action.busy.value || !session.online"
              @click="setActive(entry, true)"
            >
              Aktifkan</button
            ><button
              class="button secondary"
              :disabled="action.busy.value || !session.online"
              @click="reject(entry.invite!)"
            >
              Tolak
            </button>
          </div>
        </article>
      </div>
      <div v-if="openInvites.length" class="staff-group">
        <h3>Undangan terbuka</h3>
        <article v-for="entry in openInvites" :key="entry.id" class="staff-row">
          <div>
            <strong>{{ entry.name }}</strong>
            <small>Berlaku sampai {{ dateTime(entry.expiresAt) }}</small>
            <input
              :value="joinUrl(entry.id)"
              readonly
              :aria-label="'Tautan undangan ' + entry.name"
              @focus="($event.target as HTMLInputElement).select()"
            />
          </div>
          <div class="staff-actions">
            <a
              class="button"
              :href="shareUrl(entry)"
              target="_blank"
              rel="noopener noreferrer"
              ><MessageCircle :size="17" />Kirim lewat WhatsApp</a
            ><button class="button secondary" @click="copy(entry)">
              <Copy :size="17" />Salin</button
            ><button
              class="button secondary"
              :disabled="action.busy.value || !session.online"
              @click="revoke(entry)"
            >
              Cabut
            </button>
          </div>
        </article>
        <p v-if="copied" class="field-help" role="status">{{ copied }}</p>
      </div>
      <div class="staff-group">
        <article v-for="entry in settled" :key="entry.id" class="staff-row">
          <div>
            <strong>{{ entry.name }}</strong>
            <small
              >{{ entry.role === "owner" ? "Pemilik toko" : "Kasir"
              }}<template v-if="entry.invite?.claimedContact">
                · {{ entry.invite.claimedContact }}</template
              ></small
            >
            <p v-if="confirming === entry.id" class="notice compact">
              {{ entry.name }} langsung tidak bisa membuka atau menyimpan data.
              Jika shift-nya masih terbuka, tutup di Shift kasir.
            </p>
          </div>
          <div class="staff-actions">
            <span
              class="badge"
              :class="entry.state === 'active' ? 'green' : 'neutral'"
              >{{ label[entry.state] }}</span
            >
            <template v-if="entry.role === 'kasir'">
              <button
                v-if="!entry.active"
                class="button secondary"
                :disabled="action.busy.value || !session.online"
                @click="setActive(entry, true)"
              >
                Aktifkan</button
              ><button
                v-else-if="confirming !== entry.id"
                class="button secondary"
                :disabled="action.busy.value || !session.online"
                @click="confirming = entry.id"
              >
                Nonaktifkan</button
              ><template v-else
                ><button
                  class="button secondary"
                  :disabled="action.busy.value"
                  @click="confirming = ''"
                >
                  Batal</button
                ><button
                  class="button danger"
                  :disabled="action.busy.value || !session.online"
                  @click="setActive(entry, false)"
                >
                  Ya, nonaktifkan
                </button></template
              >
            </template>
          </div>
        </article>
      </div>
    </AsyncState>
  </section>
</template>
<style scoped>
.staff-access {
  padding: 20px 24px;
  margin-bottom: 20px;
}
.staff-access .panel-heading {
  padding: 0 0 16px;
}
.staff-group h3 {
  margin: 18px 0 4px;
  font-size: 15px;
}
.staff-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 20px;
  padding: 14px 0;
  border-top: 1px solid var(--border);
}
.staff-row > div:first-child {
  flex: 1 1 260px;
  min-width: 0;
}
.staff-row strong,
.staff-row p {
  overflow-wrap: anywhere;
}
.staff-row small {
  display: block;
  color: var(--muted-foreground);
}
.staff-row input {
  margin-top: 8px;
}
.staff-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
</style>
