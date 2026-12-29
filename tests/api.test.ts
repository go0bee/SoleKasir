import { describe, expect, it, vi } from "vitest";
import { ApiError, createApi, isUncertain } from "../src/lib/api";
import { resolveApiUrl, validateApiBuild } from "../src/lib/api-config";

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const refused = (code: string, status: number) => reply({ error: { code, message: code } }, status);
function setup(...answers: (Response | Error)[]) {
  const send = vi.fn(async (_url: string, _init: RequestInit) => {
    const answer = answers.shift()!;
    if (answer instanceof Error) throw answer;
    return answer;
  });
  const token = vi.fn(async (fresh: boolean) => (fresh ? "baru" : "lama")),
    closed = vi.fn();
  const api = createApi({ baseUrl: "https://api.test", token, storeId: () => "toko", fetch: send as never, wait: async () => {}, onStoreClosed: closed });
  const headers = (call: number) => send.mock.calls[call]![1].headers as Record<string, string>;
  return { api, send, token, closed, headers };
}

describe("klien API", () => {
  it("mengirim token, toko, dan kunci idempotensi", async () => {
    const { api, send, headers } = setup(reply({ data: { id: "1" } }, 201));
    expect(await api.post("/orders", { a: 1 }, "kunci")).toEqual({ id: "1" });
    expect(send.mock.calls[0]![0]).toBe("https://api.test/api/v1/orders");
    expect(headers(0)).toMatchObject({ Authorization: "Bearer lama", "X-Store-ID": "toko", "Idempotency-Key": "kunci" });
  });
  it("meminta token baru sekali saat sesi ditolak", async () => {
    const { api, headers } = setup(refused("UNAUTHENTICATED", 401), reply({ data: 1 }));
    expect(await api.get("/x")).toBe(1);
    expect(headers(1).Authorization).toBe("Bearer baru");
    const again = setup(refused("UNAUTHENTICATED", 401), refused("UNAUTHENTICATED", 401));
    await expect(again.api.get("/x")).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
    expect(again.send).toHaveBeenCalledTimes(2);
  });
  it("mengulang yang ditolak karena terlalu rapat dengan kunci yang sama", async () => {
    const { api, headers } = setup(refused("RATE_LIMITED", 429), reply({ data: 1 }));
    await api.post("/x", {}, "k");
    expect(headers(1)["Idempotency-Key"]).toBe("k");
  });
  it("jaringan putus dianggap belum pasti dan tidak diulang diam-diam", async () => {
    const { api, send } = setup(new TypeError("Failed to fetch"));
    const error = await api.post("/x", {}, "k").catch((value) => value);
    expect(isUncertain(error)).toBe(true);
    expect(send).toHaveBeenCalledTimes(1);
  });
  it("jawaban HTML berarti alamat API salah", async () => {
    const { api } = setup(new Response("<!doctype html>", { status: 200 }));
    await expect(api.get("/x")).rejects.toMatchObject({ code: "API_UNREACHABLE" });
  });
  it("halaman pelanggan dibaca tanpa token dan tanpa toko", async () => {
    const { api, token, headers } = setup(reply({ data: { status: "done" } }));
    expect(await api.open("/public/tracking/x")).toEqual({ status: "done" });
    expect(token).not.toHaveBeenCalled();
    expect(Object.keys(headers(0))).toEqual(["Accept"]);
  });
  it("memberi tahu saat langganan toko tidak aktif", async () => {
    const { api, closed } = setup(refused("SUBSCRIPTION_INACTIVE", 403));
    await expect(api.get("/x")).rejects.toBeInstanceOf(ApiError);
    expect(closed).toHaveBeenCalledOnce();
  });
  it("membaca semua halaman dan membuang saringan kosong", async () => {
    const { api, send } = setup(reply({ data: [{ n: 1 }], meta: { total: 150 } }), reply({ data: [{ n: 2 }], meta: { total: 150 } }));
    expect(await api.all("/x", { status: undefined, q: "" })).toEqual([{ n: 1 }, { n: 2 }]);
    expect(send.mock.calls.map((call) => call[0])).toEqual(["https://api.test/api/v1/x?page=1&page_size=100", "https://api.test/api/v1/x?page=2&page_size=100"]);
  });
});

it("alamat API dirapikan dan wajib di Vercel", () => {
  expect(resolveApiUrl({ VITE_API_URL: " https://api.test/api/v1/ " })).toBe("https://api.test");
  expect(() => validateApiBuild({})).not.toThrow();
  expect(() => validateApiBuild({ VERCEL: "1" })).toThrow("VITE_API_URL");
  expect(() => validateApiBuild({ VITE_API_URL: "api.test" })).toThrow("alamat lengkap");
});
