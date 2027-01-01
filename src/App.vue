<script setup lang="ts">
import { ref, provide, watch, computed } from "vue";
import { useRoute, useRouter } from "vue-router";
import {
  House,
  ClipboardList,
  Plus,
  Users,
  Menu,
  Footprints,
  ChartNoAxesCombined,
  SlidersHorizontal,
  Layers,
  WifiOff,
  ShieldCheck,
  Wallet,
  Store,
  Printer,
  ShoppingCart,
  PanelLeft,
  ChevronDown,
  Banknote,
  Boxes,
  CalendarCheck,
  Gift,
  Hammer,
  IdCard,
  Receipt,
} from "lucide-vue-next";
import { useSession } from "./stores/session";
import { defaultSettings, dateTime } from "./domain/business";
import { getSettings } from "./data/repository";
import { errorText, settingsKey, reloadSettingsKey } from "./components/state";
import { homePath } from "./lib/home-path";
import UpdateNotice from "./components/UpdateNotice.vue";
import SubscriptionNotice from "./components/SubscriptionNotice.vue";
const session = useSession(),
  route = useRoute(),
  router = useRouter(),
  settings = ref({ ...defaultSettings });
const settingsError = ref("");
/** Profil toko dari server, template pesan dari perangkat. */
async function reloadSettings() {
  const store = session.activeStoreId;
  try {
    const loaded = await getSettings();
    if (store !== session.activeStoreId) return;
    settings.value = loaded;
    settingsError.value = "";
  } catch (error) {
    if (store === session.activeStoreId) settingsError.value = errorText(error);
  }
}
provide(settingsKey, settings);
provide(reloadSettingsKey, reloadSettings);
watch(
  () => [
    session.user?.uid,
    session.activeStoreId,
    session.accessState,
    session.storeName,
  ],
  () => {
    settings.value = {
      ...defaultSettings,
      name: session.storeName || defaultSettings.name,
    };
    settingsError.value = "";
    if (session.member && session.accessState === "active")
      void reloadSettings();
  },
  { immediate: true },
);
const standalone = computed(
  () =>
    route.meta.public ||
    route.meta.account ||
    (route.meta.admin &&
      session.platformAdmin &&
      (!session.member || session.accessState !== "active")),
);
const routeReady = ref(false);
void router.isReady().then(() => {
  routeReady.value = true;
});
watch(
  () => [
    routeReady.value,
    session.loading,
    session.accessState,
    session.user?.uid,
    session.platformAdmin,
    route.path,
  ],
  () => {
    if (!routeReady.value || !route.matched.length || session.loading) return;
    if (route.meta.account && !session.user) {
      void router.replace("/login");
      return;
    }
    if (
      session.user &&
      (route.path === "/login" ||
        route.path === "/signup" ||
        (route.path === "/pending" &&
          ((session.member && session.accessState === "active") ||
            session.platformAdmin)))
    ) {
      void router.replace(homePath(session));
      return;
    }
    if (
      !route.meta.public &&
      !route.meta.account &&
      !route.meta.admin &&
      (!session.user || !session.member || session.accessState !== "active")
    )
      void router.replace(session.user ? homePath(session) : "/login");
    if (route.meta.admin && !session.platformAdmin)
      void router.replace(session.user ? "/pending" : "/login");
  },
);
const navigation = [
  { to: "/app", label: "Beranda", icon: House },
  { to: "/orders", label: "Order", icon: ClipboardList },
  { to: "/orders/new", label: "Buat Order", icon: Plus },
  { to: "/customers", label: "Pelanggan", icon: Users },
  { to: "/more", label: "Lainnya", icon: Menu },
];
// Desktop: pekerjaan harian dan pengelolaan toko dipisah, tanpa lewat menu "Lainnya".
const daily = [
  { to: "/orders/new", label: "Kasir", icon: ShoppingCart },
  { to: "/app", label: "Beranda", icon: House },
  { to: "/orders", label: "Order", icon: ClipboardList },
  { to: "/customers", label: "Pelanggan", icon: Users },
  { to: "/tasks", label: "Pekerjaan", icon: Hammer },
  { to: "/shifts", label: "Shift kasir", icon: Wallet },
];
const manage = computed(() => [
  ...(session.owner
    ? [
        { to: "/reports", label: "Laporan", icon: ChartNoAxesCombined },
        { to: "/expenses", label: "Pengeluaran", icon: Receipt },
        { to: "/catalog", label: "Katalog & promosi", icon: Layers },
        { to: "/membership", label: "Member & poin", icon: Gift },
        { to: "/stock", label: "Stok", icon: Boxes },
        { to: "/staff", label: "Karyawan", icon: IdCard },
        { to: "/payroll", label: "Gaji", icon: Banknote },
        { to: "/locations", label: "Outlet & drop point", icon: Store },
      ]
    : []),
  { to: "/printer", label: "Printer & nota", icon: Printer },
  ...(session.owner
    ? [
        { to: "/settings", label: "Pengaturan", icon: SlidersHorizontal },
        { to: "/plan", label: "Langganan", icon: CalendarCheck },
      ]
    : []),
]);
// Menu samping bisa dilipat; pilihannya diingat di perangkat ini.
const sidebarKey = "solekasir:menu-lipat";
const readFold = () => {
  try {
    return localStorage.getItem(sidebarKey) === "1";
  } catch {
    return false;
  }
};
const folded = ref(readFold()),
  dailyOpen = ref(true),
  manageOpen = ref(true);
function toggleSidebar() {
  folded.value = !folded.value;
  try {
    localStorage.setItem(sidebarKey, folded.value ? "1" : "0");
  } catch {
    // Penyimpanan diblokir: menu tetap bisa dilipat untuk sesi ini.
  }
}
const initials = computed(() =>
  (session.member?.name || session.user?.email || "S")
    .split(" ")
    .map((x) => x[0])
    .slice(0, 2)
    .join("")
    .toUpperCase(),
);
function active(to: string) {
  return to === "/app"
    ? route.path === "/app"
    : to === "/orders"
      ? route.path.startsWith("/orders") && route.path !== "/orders/new"
      : route.path.startsWith(to);
}
</script>
<template>
  <RouterView
    v-if="standalone"
    :key="
      route.fullPath + session.activeStoreId + (session.user?.uid || 'guest')
    "
  />
  <div
    v-else-if="session.member && session.accessState === 'active'"
    class="app-shell"
    :class="{ folded, 'is-pos': route.path === '/orders/new' }"
  >
    <aside class="sidebar no-print">
      <RouterLink to="/app" class="brand"
        ><span class="brand-mark"><Footprints :size="22" /></span
        ><span
          >{{ settings.name }}<small>Kasir sepatu</small></span
        ></RouterLink
      >
      <button
        type="button"
        class="nav-label"
        aria-controls="menu-harian"
        :aria-expanded="dailyOpen"
        @click="dailyOpen = !dailyOpen"
      >
        Harian<ChevronDown :size="15" />
      </button>
      <nav v-show="dailyOpen" id="menu-harian" aria-label="Navigasi utama">
        <RouterLink
          v-for="nav in daily"
          :key="nav.to"
          :to="nav.to"
          :class="{ active: active(nav.to) }"
          :aria-current="active(nav.to) ? 'page' : undefined"
          ><component :is="nav.icon" :size="19" />{{ nav.label }}</RouterLink
        >
      </nav>
      <button
        type="button"
        class="nav-label"
        aria-controls="menu-toko"
        :aria-expanded="manageOpen"
        @click="manageOpen = !manageOpen"
      >
        Kelola toko<ChevronDown :size="15" />
      </button>
      <nav v-show="manageOpen" id="menu-toko" aria-label="Pengelolaan toko">
        <RouterLink
          v-for="nav in manage"
          :key="nav.to"
          :to="nav.to"
          :class="{ active: active(nav.to) }"
          :aria-current="active(nav.to) ? 'page' : undefined"
          ><component :is="nav.icon" :size="19" />{{ nav.label }}</RouterLink
        >
        <RouterLink
          v-if="session.platformAdmin"
          to="/admin/subscriptions"
          :class="{ active: route.meta.admin }"
          ><ShieldCheck :size="19" />Pengelola SoleKasir</RouterLink
        >
      </nav>
    </aside>
    <div class="workspace">
      <header class="topbar no-print">
        <div class="breadcrumb">
          <button
            type="button"
            class="sidebar-toggle"
            aria-label="Menu samping"
            :aria-expanded="!folded"
            @click="toggleSidebar"
          >
            <PanelLeft :size="18" />
          </button>
          <strong>{{ route.meta.title }}</strong>
        </div>
        <div class="topbar-right">
          <span class="connection" :class="{ offline: !session.online }"
            ><i />{{ session.online ? "Terhubung" : "Offline" }}</span
          ><span class="today desktop-only">{{
            dateTime(Date.now()).split(",")[0]
          }}</span
          ><RouterLink to="/more" class="topbar-account" aria-label="Akun Anda"
            ><span class="avatar small">{{ initials }}</span
            ><span class="desktop-only"
              ><strong>{{ session.member?.name || "Tim toko" }}</strong
              ><small>{{ session.owner ? "Pemilik toko" : "Kasir" }}</small></span
            ></RouterLink
          >
        </div>
      </header>
      <div v-if="!session.online" class="offline-banner no-print" role="alert">
        <WifiOff :size="19" /><span
          >Internet terputus. Order dan pembayaran baru bisa disimpan setelah tersambung lagi.</span
        >
      </div>
      <UpdateNotice />
      <SubscriptionNotice />
      <main id="main" class="main-content">
        <p v-if="settingsError" class="notice no-print" role="alert">
          Profil toko belum terbaca, jadi nota belum lengkap. {{ settingsError }}
          <button type="button" class="text-link" @click="reloadSettings">
            Coba lagi
          </button>
        </p>
        <RouterView
          :key="
            route.fullPath +
            session.activeStoreId +
            (session.user?.uid || 'guest')
          "
        />
      </main>
      <footer class="workspace-footer no-print">
        <span
          >{{ settings.name }}</span
        ><span>Asia/Jakarta</span>
      </footer>
    </div>
    <nav class="mobile-nav no-print" aria-label="Navigasi utama mobile">
      <RouterLink
        v-for="nav in navigation"
        :key="nav.to"
        :to="nav.to"
        :class="{
          active: active(nav.to),
          'mobile-create': nav.to === '/orders/new',
        }"
        :aria-current="active(nav.to) ? 'page' : undefined"
        ><span><component :is="nav.icon" :size="21" /></span
        ><small>{{ nav.label }}</small></RouterLink
      >
    </nav>
  </div>
  <main v-else class="state-block" role="status">
    <strong>Memeriksa akses ruang kerja…</strong>
  </main>
</template>
