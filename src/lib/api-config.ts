type Environment = Readonly<Record<string, string | boolean | undefined>>;
/** Kosong berarti satu alamat dengan aplikasi, misalnya lewat proxy Vite. */
export function resolveApiUrl(env: Environment): string {
  const value =
    typeof env.VITE_API_URL === "string" ? env.VITE_API_URL.trim() : "";
  return value.replace(/\/+$/, "").replace(/\/api\/v1$/, "");
}
export function validateApiBuild(env: Environment): void {
  const url = resolveApiUrl(env);
  if (!url) {
    // Vercel hanya menyajikan berkas, jadi /api di alamat yang sama tidak ada.
    if (env.VERCEL === "1")
      throw new Error(
        "VITE_API_URL belum diisi. Isi dengan alamat HTTPS backend SoleKasir, lalu build ulang.",
      );
    return;
  }
  if (!/^https?:\/\/[^\s/]+/.test(url))
    throw new Error("VITE_API_URL harus alamat lengkap, misalnya https://api.contoh.id.");
}
