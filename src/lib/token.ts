/** Token link dan undangan dari server: 64 huruf heksadesimal. */
export const isToken = (value: unknown): value is string =>
  typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
