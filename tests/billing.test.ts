import { beforeEach, describe, expect, it, vi } from "vitest";
const calls = vi.hoisted(() => ({ list: [] as unknown[][], answer: {} as Record<string, unknown> }));
vi.mock("../src/data/client", () => {
  const call = (method: string) => async (...args: unknown[]) => {
    calls.list.push([method, ...args]);
    return structuredClone(calls.answer[method]);
  };
  return { api: { get: call("get"), post: call("post"), put: call("put"), page: call("page") } };
});
vi.mock("../src/data/guard", () => ({ guard: () => {} }));
vi.mock("../src/lib/firebase", () => ({ auth: {} }));
import { buySubscription, getBilling, savePlan } from "../src/data/billing";
import { toSubscription } from "../src/data/subscriptions";
import { canCheckout, daysLeft, methodCodes, subscriptionPhase } from "../src/domain/billing";
import { Timestamp } from "../src/lib/time";

const invoice = {
  id: "i1", plan_name: "Pro", period: "month", amount: 75000, status: "pending", is_live: false,
  checkout_url: "https://bayar.test/1", expires_at: "2027-01-01T03:05:00Z", paid_at: null,
  previous_until: "", paid_until: "", created_at: "2027-01-01T03:00:00Z",
};
const row = {
  access: "active" as const, expires_on: "2027-01-10", works_until: "2027-01-17", reason: "", is_trial: false,
  plan: { id: "p1", code: "basic", name: "Basic", max_outlets: 1, features: [] },
};
beforeEach(() => { calls.list = []; });

describe("masa langganan", () => {
  const at = (time: string) => subscriptionPhase(toSubscription(row), Date.parse(time + "+07:00"));
  it("mengikuti tanggal WIB sampai detik terakhir masa tenggang", () => {
    expect(at("2027-01-02T23:59:59")).toBe("active");
    expect(at("2027-01-03T00:00:00")).toBe("ending");
    expect(at("2027-01-10T23:59:59")).toBe("ending");
    expect(at("2027-01-11T00:00:00")).toBe("grace");
    expect(at("2027-01-17T23:59:59")).toBe("grace");
    expect(at("2027-01-18T00:00:00")).toBe("ended");
  });
  it("mendahulukan keputusan server", () => {
    const now = Date.parse("2027-01-02T00:00:00Z");
    expect(subscriptionPhase(toSubscription({ ...row, access: "suspended" }), now)).toBe("suspended");
    expect(subscriptionPhase(toSubscription({ ...row, access: "expired", expires_on: "", works_until: "" }), now)).toBe("ended");
    expect(subscriptionPhase(toSubscription({ ...row, expires_on: "", works_until: "", plan: null }), now)).toBe("endless");
  });
  it("menghitung hari ini sebagai satu hari", () => {
    expect(daysLeft(toSubscription(row), Date.parse("2027-01-10T20:00:00+07:00"))).toBe(1);
    expect(daysLeft(toSubscription(row), Date.parse("2027-01-12T20:00:00+07:00"))).toBe(0);
  });
});

it("membuka halaman bayar hanya selama terbuka dan hanya alamat web", async () => {
  calls.answer.post = invoice;
  const bill = await buySubscription("p2", "year", true);
  expect(calls.list[0]).toEqual(["post", "/billing/invoices", { plan_id: "p2", period: "year", terms_shown: true }]);
  const before = Date.parse("2027-01-01T03:04:59Z");
  expect(canCheckout(bill, before)).toBe(true);
  expect(canCheckout(bill, before + 1000)).toBe(false);
  expect(canCheckout({ ...bill, status: "paid" }, before)).toBe(false);
  expect(canCheckout({ ...bill, checkoutUrl: "javascript:alert(1)" }, before)).toBe(false);
  expect(canCheckout({ ...bill, expiresAt: null }, before)).toBe(false);
});

it("membaca paket, harga, dan tagihan terbuka dari server", async () => {
  calls.answer.get = {
    subscription: row, can_pay: true, is_live: false, open_invoice: invoice,
    plans: [{ id: "p1", code: "basic", name: "Basic", description: "", max_outlets: null, features: ["payroll"],
      offers: [{ period: "month", amount: 40000, paid_until: "2027-02-10", terms_required: false }] }],
  };
  const billing = await getBilling();
  expect(billing.plans[0]).toMatchObject({ maxOutlets: null, offers: [{ amount: 40000, paidUntil: "2027-02-10", termsRequired: false }] });
  expect(billing.openInvoice?.expiresAt).toEqual(Timestamp.parse(invoice.expires_at));
});

it("mengirim kode hanya saat paket dibuat, dan null untuk yang kosong", async () => {
  const plan = { name: " Pro ", description: "", priceMonth: 75000, priceYear: null, maxOutlets: null, features: [], active: true, sortOrder: 2 };
  calls.answer.post = calls.answer.put = { features: [] };
  await savePlan(plan, "", "pro");
  await savePlan(plan, "p2", "pro");
  expect(calls.list[0]![2]).toMatchObject({ code: "pro", name: "Pro", price_year: null, max_outlets: null });
  expect(calls.list[1]![1]).toBe("/admin/plans/p2");
  expect(calls.list[1]![2]).not.toHaveProperty("code");
});

it("merapikan kode metode bayar", () => {
  expect(methodCodes(" QRIS, va_bri\nqris,, ")).toEqual(["qris", "va_bri"]);
  expect(methodCodes(" ")).toEqual([]);
});
