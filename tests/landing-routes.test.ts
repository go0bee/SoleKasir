import { beforeEach, expect, it, vi } from "vitest";

type Route = { path: string; meta?: Record<string, unknown>; redirect?: string };
const harness = vi.hoisted(() => ({
  routes: [] as Route[],
  guard: null as null | ((to: { path: string; meta: Record<string, unknown> }) => Promise<unknown>),
  session: {} as Record<string, unknown>,
}));
vi.mock("vue-router", () => ({
  createWebHistory: () => ({}),
  createRouter: (options: { routes: Route[] }) => {
    harness.routes = options.routes;
    return {
      beforeEach: (guard: typeof harness.guard) => { harness.guard = guard; },
      afterEach: () => {},
    };
  },
}));
vi.mock("../src/stores/session", () => ({ useSession: () => harness.session }));
vi.mock("../src/features/LoginView.vue", () => ({ default: {} }));
import "../src/router";

beforeEach(() => {
  harness.session = { ready: Promise.resolve(), user: null, member: null, accessState: "unassigned", platformAdmin: false, owner: false };
});

function visit(path: string) {
  const route = harness.routes.find((entry) => entry.path === path);
  expect(route, `Missing route ${path}`).toBeDefined();
  return harness.guard!({ path, meta: route!.meta || {} });
}

it("public homepage renders without waiting for Firebase readiness", async () => {
  harness.session.ready = { then: () => { throw new Error("Landing must not wait for auth"); } };
  expect(await visit("/")).toBeUndefined();
});

it("signed-in users can still read the public homepage", async () => {
  Object.assign(harness.session, { user: { uid: "owner" }, member: { role: "owner" }, accessState: "active", owner: true });
  expect(await visit("/")).toBeUndefined();
});

it("workspace remains protected and guests are sent to login", async () => {
  expect(await visit("/app")).toBe("/login");
  expect(await visit("/orders")).toBe("/login");
});

it("active members enter workspace and auth pages redirect there", async () => {
  Object.assign(harness.session, { user: { uid: "owner" }, member: { role: "owner" }, accessState: "active", owner: true });
  expect(await visit("/app")).toBeUndefined();
  expect(await visit("/login")).toBe("/app");
  expect(await visit("/signup")).toBe("/app");
});

it.each(["pending", "rejected", "expired"])("%s businesses cannot enter workspace", async (accessState) => {
  Object.assign(harness.session, { user: { uid: "applicant" }, accessState });
  expect(await visit("/app")).toBe("/pending");
  expect(await visit("/login")).toBe("/pending");
});

it("platform admins reach approvals while ordinary applicants cannot", async () => {
  Object.assign(harness.session, { user: { uid: "admin" }, platformAdmin: true });
  expect(await visit("/app")).toBe("/admin/subscriptions");
  expect(await visit("/login")).toBe("/admin/subscriptions");
  expect(await visit("/admin/subscriptions")).toBe(true);
  harness.session.platformAdmin = false;
  expect(await visit("/admin/subscriptions")).toBe("/pending");
});

it("invoice URLs remain public and kasir cannot open owner reports", async () => {
  expect(await visit("/invoice/:token")).toBeUndefined();
  Object.assign(harness.session, { user: { uid: "cashier" }, member: { role: "kasir" }, accessState: "active" });
  expect(await visit("/reports")).toBe("/more");
});

it("general POS management routes remain owner-only while cashier can work shifts and print", async () => {
  Object.assign(harness.session, { user: { uid: "cashier" }, member: { role: "kasir" }, accessState: "active" });
  for (const path of ["/catalog", "/locations"])
    expect(await visit(path)).toBe("/more");
  for (const path of ["/shifts", "/printer", "/orders/new"])
    expect(await visit(path)).toBeUndefined();
});

it("inactive accounts cannot reach new operational or management routes", async () => {
  Object.assign(harness.session, { user: { uid: "inactive" }, member: { role: "owner" }, accessState: "expired", owner: true });
  for (const path of ["/catalog", "/locations", "/shifts", "/printer"])
    expect(await visit(path)).toBe("/pending");
});

it("legacy pages are no longer registered", () => { expect(harness.routes.some(route => route.path.startsWith("/legacy/"))).toBe(false); });

it.each(["/login", "/signup"])("%s renders while the session is still being checked", async (path) => {
  Object.assign(harness.session, { loading: true, ready: { then: () => { throw new Error("Form must not wait for auth"); } } });
  expect(await visit(path)).toBeUndefined();
});

it("customer invoices never wait for the cashier session", async () => {
  Object.assign(harness.session, { loading: true, ready: { then: () => { throw new Error("Invoice must not wait for auth"); } } });
  for (const path of ["/invoice/abc", "/lacak/abc"]) expect(await harness.guard!({ path, meta: { public: true } })).toBeUndefined();
});

it("workspace still waits for the session check before opening", async () => {
  let release!: () => void;
  Object.assign(harness.session, { loading: true, ready: new Promise<void>((resolve) => { release = resolve; }) });
  let settled = false;
  const result = visit("/app").then((value) => { settled = true; return value; });
  await new Promise((resolve) => setTimeout(resolve, 10));
  expect(settled).toBe(false);
  release();
  expect(await result).toBe("/login");
});

it("invite links hide the token and never wait for, or bounce, a session", async () => {
  const token = "a".repeat(64), join = (path: string, params = {}) => harness.guard!({ path, meta: { public: true }, params } as never);
  Object.assign(harness.session, { user: { uid: "x" }, accessState: "unassigned", ready: { then: () => { throw new Error("Invite must not wait for auth"); } } });
  expect(await join("/join")).toBeUndefined();
  expect(await join("/join/main/" + token, { store: "main", token })).toEqual({ path: "/join", query: {}, replace: true });
  expect(await join("/join/main/x", { store: "main", token: "x" })).toEqual({ path: "/join", query: { tautan: "salah" }, replace: true });
});

it("a deactivated cashier only sees the pending page", async () => {
  Object.assign(harness.session, { user: { uid: "x" }, accessState: "inactive" });
  for (const path of ["/app", "/orders", "/staff"]) expect(await visit(path)).toBe("/pending");
});
