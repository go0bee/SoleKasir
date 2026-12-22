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
} from "lucide-vue-next";
import { useSession } from "./stores/session";
import { defaultSettings, dateTime } from "./domain/business";
import { getSettings } from "./data/repository";
import { settingsKey, reloadSettingsKey } from "./components/state";
const session = useSession(),
  route = useRoute(),
  router = useRouter(),
  settings = ref({ ...defaultSettings });
const settingsError = ref("");
let settingsGeneration = 0;
async function reloadSettings() {
  const generation = ++settingsGeneration;
  try {
    const value = await getSettings();
    if (generation === settingsGeneration) {
      settings.value = value;
      settingsError.value = "";
    }
  } catch {
    if (generation === settingsGeneration)
      settingsError.value =
        "Identitas toko belum dapat dimuat. Coba muat ulang halaman.";
  }
}
provide(settingsKey, settings);
provide(reloadSettingsKey, reloadSettings);
watch(
  () => [session.user?.uid, session.activeStoreId, session.accessState],
  () => {
    settingsGeneration++;
    settings.value = { ...defaultSettings };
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
      void router.replace(
        session.member && session.accessState === "active"
          ? "/app"
          : session.platformAdmin
            ? "/admin/subscriptions"
            : "/pending",
      );
      return;
    }
    if (
      !route.meta.public &&
      !route.meta.account &&
      !route.meta.admin &&
      (!session.user || !session.member || session.accessState !== "active")
    )
      void router.replace(session.user ? "/pending" : "/login");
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
  { to: "/app", label: "Beranda", icon: House },
  { to: "/orders", label: "Order", icon: ClipboardList },
  { to: "/customers", label: "Pelanggan", icon: Users },
  { to: "/shifts", label: "Shift kasir", icon: Wallet },
];
const manage = computed(() => [
  ...(session.owner
    ? [
        { to: "/reports", label: "Laporan", icon: ChartNoAxesCombined },
        { to: "/catalog", label: "Katalog & promosi", icon: Layers },
        { to: "/locations", label: "Outlet", icon: Store },
      ]
    : []),
  { to: "/printer", label: "Printer & nota", icon: Printer },
  ...(session.owner
    ? [{ to: "/settings", label: "Pengaturan", icon: SlidersHorizontal }]
    : []),
]);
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
  >
    <aside class="sidebar on-brand no-print">
      <RouterLink to="/app" class="brand"
        ><span class="brand-mark"><Footprints :size="22" /></span
        ><span
          >{{ settings.name }}</span
        ></RouterLink
      >
      <RouterLink to="/orders/new" class="button sidebar-create"
        ><Plus :size="18" />Buat order</RouterLink
      >
      <nav aria-label="Navigasi utama">
        <RouterLink
          v-for="nav in daily"
          :key="nav.to"
          :to="nav.to"
          :class="{ active: active(nav.to) }"
          :aria-current="active(nav.to) ? 'page' : undefined"
          ><component :is="nav.icon" :size="19" />{{ nav.label }}</RouterLink
        >
      </nav>
      <span class="nav-label manage-label">Kelola toko</span>
      <nav aria-label="Pengelolaan toko">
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
          ><ShieldCheck :size="19" />Persetujuan langganan</RouterLink
        >
      </nav>
      <RouterLink
        to="/more"
        class="sidebar-account"
        :class="{ active: active('/more') }"
        aria-label="Akun dan menu lainnya"
      >
        <span class="avatar">{{ initials }}</span
        ><span
          ><strong>{{ session.member?.name || "Tim toko" }}</strong
          ><small>{{ session.owner ? "Pemilik toko" : "Kasir" }}</small></span
        ><Menu :size="18" />
      </RouterLink>
    </aside>
    <div class="workspace">
      <header class="topbar no-print">
        <div class="breadcrumb">
          <strong>{{ route.meta.title }}</strong>
        </div>
        <div class="topbar-right">
          <span class="connection" :class="{ offline: !session.online }"
            ><i />{{ session.online ? "Terhubung" : "Offline" }}</span
          ><span class="today desktop-only">{{
            dateTime(Date.now()).split(",")[0]
          }}</span
          ><RouterLink to="/more" class="avatar small" aria-label="Akun Anda">{{
            initials
          }}</RouterLink>
        </div>
      </header>
      <div v-if="!session.online" class="offline-banner no-print" role="alert">
        <WifiOff :size="19" /><span
          >Koneksi terputus. Order, pembayaran, dan perubahan hanya dapat
          disimpan saat online.</span
        >
      </div>
      <div v-if="settingsError" class="notice no-print">
        {{ settingsError }}
      </div>
      <main id="main" class="main-content">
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
        ><span><component :is="nav.icon" :size="21" /></span
        ><small>{{ nav.label }}</small></RouterLink
      >
    </nav>
  </div>
  <main v-else class="state-block" role="status">
    <strong>Memeriksa akses ruang kerja…</strong>
  </main>
</template>
