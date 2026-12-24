import { describe, expect, it } from "vitest";
import { orderNumber, orderSearch, orderTag } from "../src/lib/order-number";

const id = "4f8a1c2e-1111-4222-8333-444455556666";
// 23 Desember pukul 18.00 UTC sudah tanggal 24 di Jakarta.
const at = Date.parse("2026-12-23T18:00:00Z");

describe("nomor order", () => {
  it("memakai awalan toko, tanggal Jakarta, dan 8 huruf pertama ID", () => {
    expect(orderNumber("SK", id, at)).toBe("SK-261224-4F8A1C2E");
    expect(orderNumber("TOKO12", id, at)).toBe("TOKO12-261224-4F8A1C2E");
  });
  it("awalan rusak memakai SK, dan ID yang bukan UUID memakai format lama", () => {
    for (const prefix of ["", "a", "TERLALU", "S K", undefined])
      expect(orderNumber(prefix, id, at)).toBe("SK-261224-4F8A1C2E");
    expect(orderNumber("SK", "order-1", at)).toBe("POS-ORDER-1");
  });
  it("tulisan di label selalu memuat bagian yang unik", () => {
    expect(orderTag("SK-261224-4F8A1C2E")).toBe("SK-261224-4F8A1C2E");
    expect(orderTag("TOKO12-261224-4F8A1C2E")).toBe("TOKO12-261224-4F8A1C2E");
    expect(orderTag("POS-" + id.toUpperCase())).toBe("POS-4F8A1C2E");
    expect(orderTag("POS-DEMO-POS-ORDER")).toBe("POS-DEMO-POS-ORDER");
  });
});

describe("pencarian order", () => {
  it("menerima nomor lama, nomor baru, dan awalan apa pun", () => {
    expect(orderSearch(" pos-4f8a1c2e-1111 ")).toEqual({ number: "POS-4F8A1C2E-1111", code: "4f8a1c2e", customers: false });
    expect(orderSearch("sk-261224-4f8a1c2e")).toEqual({ number: "SK-261224-4F8A1C2E", code: "4f8a1c2e", customers: false });
    expect(orderSearch("ZZ9-261224")).toEqual({ number: "ZZ9-261224", code: "", customers: false });
    expect(orderSearch("POS-DEMO")).toEqual({ number: "POS-DEMO", code: "", customers: false });
  });
  it("menerima kode pendek tanpa melewatkan pelanggan", () => {
    expect(orderSearch("4F8A1C2E")).toEqual({ number: "", code: "4f8a1c2e", customers: true });
    expect(orderSearch("08123456")).toEqual({ number: "", code: "08123456", customers: true });
  });
  it("nomor WhatsApp dengan tanda hubung tetap mencari pelanggan", () => {
    for (const text of ["0812-1111-2222", "62812-1111", "+62 812-1111-2222"])
      expect(orderSearch(text).customers).toBe(true);
  });
  it("nama dan nomor WhatsApp tetap mencari pelanggan", () => {
    for (const text of ["Alya", "Al-Amin", "SK-", "081211112222", "Dede"])
      expect(orderSearch(text)).toMatchObject({ code: "", customers: true });
  });
});
