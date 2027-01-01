import { createRouter, createWebHistory } from "vue-router";
import { useSession } from "./stores/session";
import { homePath } from "./lib/home-path";
import { clearInvite, saveInvite, tokenOfHash } from "./lib/invite-link";
const DashboardView = () => import("./features/CommerceDashboardView.vue");
const OrdersView = () => import("./features/CommerceOrdersView.vue");
const NewOrderView = () => import("./features/CommerceNewOrderView.vue");
const OrderDetailView = () => import("./features/CommerceOrderDetailView.vue");
const CustomersView = () => import("./features/CustomersView.vue");
const MoreView = () => import("./features/MoreView.vue");
const ServicesView = () => import("./features/CommerceCatalogView.vue");
const SettingsView = () => import("./features/SettingsView.vue");
const ReportsView = () => import("./features/CommerceReportsView.vue");
import LoginView from "./features/LoginView.vue";

const router = createRouter({
  history: createWebHistory(),
  scrollBehavior: (to, _from, savedPosition) =>
    savedPosition || (to.hash ? { el: to.hash, top: 24 } : { top: 0 }),
  routes: [
    {
      path: "/",
      component: () => import("./features/LandingView.vue"),
      meta: { title: "Kasir usaha jasa", public: true, landing: true },
    },
    {
      path: "/login",
      component: LoginView,
      meta: { title: "Masuk", public: true },
    },
    {
      path: "/signup",
      component: () => import("./features/SignupView.vue"),
      meta: { title: "Daftar usaha", public: true },
    },
    {
      path: "/invoice/:token",
      component: () => import("./features/PublicInvoiceView.vue"),
      meta: { title: "Nota", public: true },
    },
    {
      path: "/lacak/:token",
      component: () => import("./features/PublicTrackView.vue"),
      meta: { title: "Status order", public: true },
    },
    {
      path: "/join",
      component: () => import("./features/JoinView.vue"),
      meta: { title: "Undangan kasir", public: true },
    },
    {
      path: "/pending",
      component: () => import("./features/PendingView.vue"),
      meta: { title: "Status langganan", account: true },
    },
    {
      path: "/admin/subscriptions",
      component: () => import("./features/SubscriptionAdminView.vue"),
      meta: { title: "Persetujuan langganan", admin: true },
    },
    {
      path: "/admin/plans",
      component: () => import("./features/AdminPlansView.vue"),
      meta: { title: "Paket & aturan langganan", admin: true },
    },
    {
      path: "/admin/invoices",
      component: () => import("./features/AdminInvoicesView.vue"),
      meta: { title: "Tagihan langganan", admin: true },
    },
    { path: "/app", component: DashboardView, meta: { title: "Beranda" } },
    { path: "/orders", component: OrdersView, meta: { title: "Order" } },
    {
      path: "/orders/new",
      component: NewOrderView,
      meta: { title: "Kasir" },
    },
    {
      path: "/orders/:id",
      component: OrderDetailView,
      meta: { title: "Detail order" },
    },
    {
      path: "/customers",
      component: CustomersView,
      meta: { title: "Pelanggan" },
    },
    {
      path: "/customers/:id",
      component: CustomersView,
      meta: { title: "Detail pelanggan" },
    },
    { path: "/more", component: MoreView, meta: { title: "Lainnya" } },
    {
      path: "/catalog",
      component: ServicesView,
      meta: { title: "Katalog & promosi", owner: true },
    },
    {
      path: "/locations",
      component: () => import("./features/CommerceLocationsView.vue"),
      meta: { title: "Outlet & drop point", owner: true },
    },
    {
      path: "/shifts",
      component: () => import("./features/CommerceShiftView.vue"),
      meta: { title: "Shift kasir" },
    },
    {
      path: "/printer",
      component: () => import("./features/PrinterSettingsView.vue"),
      meta: { title: "Printer & nota" },
    },
    {
      path: "/services",
      redirect: "/catalog",
      meta: { title: "Katalog & promosi", owner: true },
    },
    {
      path: "/settings",
      component: SettingsView,
      meta: { title: "Pengaturan toko", owner: true },
    },
    {
      path: "/reports",
      component: ReportsView,
      meta: { title: "Laporan", owner: true },
    },
    {
      path: "/tasks",
      component: () => import("./features/TasksView.vue"),
      meta: { title: "Pekerjaan" },
    },
    {
      path: "/expenses",
      component: () => import("./features/ExpensesView.vue"),
      meta: { title: "Pengeluaran", owner: true },
    },
    {
      path: "/staff",
      component: () => import("./features/StaffView.vue"),
      meta: { title: "Karyawan", owner: true },
    },
    {
      path: "/payroll",
      component: () => import("./features/PayrollView.vue"),
      meta: { title: "Gaji", owner: true },
    },
    {
      path: "/stock",
      component: () => import("./features/StockView.vue"),
      meta: { title: "Stok", owner: true },
    },
    {
      path: "/membership",
      component: () => import("./features/MembershipView.vue"),
      meta: { title: "Member & poin", owner: true },
    },
    {
      path: "/plan",
      component: () => import("./features/PlanView.vue"),
      meta: { title: "Langganan", owner: true },
    },
    { path: "/:pathMatch(.*)*", redirect: "/" },
  ],
});
router.beforeEach(async (to) => {
  // The introduction is available immediately, including before auth has loaded.
  if (to.meta.landing || /^\/(invoice|lacak)\//.test(to.path)) return;
  if (to.path === "/join") {
    // Token dipindah dari alamat sebelum halaman dan skrip masuk dimuat.
    if (!to.hash) return;
    const token = tokenOfHash(to.hash);
    if (token) saveInvite(token);
    else clearInvite();
    return { path: "/join", replace: true };
  }
  const session = useSession();
  // On phones Firebase Auth loads Google scripts first. Show the form meanwhile:
  // its buttons stay disabled and App.vue redirects once the session is known.
  if (to.meta.public && session.loading) return;
  await session.ready;
  if (to.meta.public) {
    if (session.user) return homePath(session);
    return;
  }
  if (!session.user) return "/login";
  if (to.meta.admin) return session.platformAdmin ? true : "/pending";
  if (to.meta.account) return;
  if (!session.member || session.accessState !== "active")
    return homePath(session);
  // Sudah bisa bekerja: undangan yang tersimpan tidak dibutuhkan lagi.
  clearInvite();
  if (to.meta.owner && !session.owner) return "/more";
  // Order baru pasti ditolak server; jangan biarkan diisi sampai selesai.
  if (to.path === "/orders/new" && session.readOnly)
    return session.owner ? "/plan" : "/app";
});
router.afterEach((to) => {
  const landing = !!to.meta.landing;
  document.title = landing
    ? "SoleKasir · Kasir untuk usaha jasa"
    : `${String(to.meta.title || "Ruang kerja")} · SoleKasir`;
  document
    .querySelector('meta[name="robots"]')
    ?.setAttribute("content", landing ? "index, follow" : "noindex, nofollow");
  const canonical = document.querySelector('link[rel="canonical"]');
  if (landing) {
    if (!canonical) {
      const link = document.createElement("link");
      link.rel = "canonical";
      link.href = "https://solekasir.blackgecko.my.id/";
      document.head.appendChild(link);
    }
  } else canonical?.remove();
});
export default router;
