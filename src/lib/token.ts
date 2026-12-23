/** 32 byte acak sebagai 64 huruf heksadesimal, untuk tautan yang tidak bisa ditebak. */
export const randomToken = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(32)), (value) =>
    value.toString(16).padStart(2, "0"),
  ).join("");
export const isToken = (value: unknown): value is string =>
  typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
