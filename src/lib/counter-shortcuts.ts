/** Pintasan meja kasir: hanya membantu pengisian, aturan pembayaran tetap di domain. */

/** Uang pas, lalu pecahan yang biasa diserahkan pelanggan. */
export function cashSuggestions(amount: number): number[] {
  if (!Number.isInteger(amount) || amount <= 0) return [];
  const steps = amount < 20000 ? [20000, 50000, 100000] : [50000, 100000];
  return [
    ...new Set([
      amount,
      ...steps.map((step) => Math.ceil(amount / step) * step),
    ]),
  ];
}

/** Setengah tagihan, dibulatkan ke atas per seribu rupiah dan tidak melebihi total. */
export function halfPayment(total: number): number {
  if (!(total > 0)) return 0;
  return Math.min(total, Math.ceil(total / 2000) * 1000);
}

export const itemConditions = [
  "Noda",
  "Menguning",
  "Lecet",
  "Sol lepas",
  "Jahitan rusak",
  "Warna pudar",
];

const parts = (notes: string) =>
  notes
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);

export const hasCondition = (notes: string, condition: string) =>
  parts(notes).includes(condition);

/** Menambah atau melepas satu kondisi tanpa mengubah catatan yang diketik kasir. */
export function toggleCondition(notes: string, condition: string): string {
  const current = parts(notes);
  const next = current.includes(condition)
    ? current.filter((part) => part !== condition)
    : [...current, condition];
  const result = next.join(", ");
  return result.length > 1000 ? notes : result;
}
