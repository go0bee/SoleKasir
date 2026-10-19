import { createRouter, createWebHistory } from "vue-router";
import { useSession } from "./stores/session";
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
      meta: { title: "Invoice", public: true },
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
    { path: "/app", component: DashboardView, meta: { title: "Beranda" } },
    { path: "/orders", component: OrdersView, meta: { title: "Order" } },
    {
      path: "/orders/new",
      component: NewOrderView,
      meta: { title: "Buat order" },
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
      path: "/legacy/orders",
      component: () => import("./features/OrdersView.vue"),
      meta: { title: "Arsip order lama" },
    },
    {
      path: "/legacy/orders/new",
      component: () => import("./features/NewOrderView.vue"),
      meta: { title: "Order format lama", owner: true },
    },
    {
      path: "/legacy/orders/:id",
      component: () => import("./features/OrderDetailView.vue"),
      meta: { title: "Detail order lama" },
    },
    {
      path: "/legacy/services",
      component: () => import("./features/ServicesView.vue"),
      meta: { title: "Layanan format lama", owner: true },
    },
    {
      path: "/legacy/reports",
      component: () => import("./features/ReportsView.vue"),
      meta: { title: "Laporan format lama", owner: true },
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
    { path: "/:pathMatch(.*)*", redirect: "/" },
  ],
});
router.beforeEach(async (to) => {
  // The introduction is available immediately, including before auth has loaded.
  if (to.meta.landing) return;
  const session = useSession();
  await session.ready;
  if (to.path.startsWith("/invoice/")) return;
  if (to.meta.public) {
    if (session.user)
      return session.member && session.accessState === "active"
        ? "/app"
        : session.platformAdmin
          ? "/admin/subscriptions"
          : "/pending";
    return;
  }
  if (!session.user) return "/login";
  if (to.meta.admin) return session.platformAdmin ? true : "/pending";
  if (to.meta.account) return;
  if (!session.member || session.accessState !== "active")
    return session.platformAdmin ? "/admin/subscriptions" : "/pending";
  if (to.meta.owner && !session.owner) return "/more";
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
