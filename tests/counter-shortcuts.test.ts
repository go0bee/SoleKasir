import { describe, expect, it } from "vitest";
import {
  cashSuggestions,
  halfPayment,
  hasCondition,
  toggleCondition,
} from "../src/lib/counter-shortcuts";

describe("Pintasan meja kasir", () => {
  it("menawarkan uang pas lalu pecahan di atasnya, tanpa nominal ganda", () => {
    expect(cashSuggestions(145000)).toEqual([145000, 150000, 200000]);
    expect(cashSuggestions(13000)).toEqual([13000, 20000, 50000, 100000]);
    expect(cashSuggestions(100000)).toEqual([100000]);
    expect(cashSuggestions(0)).toEqual([]);
  });
  it("DP setengah dibulatkan per seribu dan tidak melebihi total", () => {
    expect(halfPayment(100000)).toBe(50000);
    expect(halfPayment(35000)).toBe(18000);
    expect(halfPayment(500)).toBe(500);
    expect(halfPayment(0)).toBe(0);
  });
  it("kondisi dapat ditambah dan dilepas tanpa menghapus ketikan kasir", () => {
    const notes = toggleCondition("tali diganti", "Noda");
    expect(notes).toBe("tali diganti, Noda");
    expect(hasCondition(notes, "Noda")).toBe(true);
    expect(toggleCondition(notes, "Noda")).toBe("tali diganti");
    const full = "x".repeat(999);
    expect(toggleCondition(full, "Noda")).toBe(full);
  });
});
