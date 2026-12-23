/** Dipakai bila hasilnya tidak diketahui: catatan bisa saja sudah masuk. */
const uncertain =
  "Jawaban server belum diterima. Periksa internet. Jika tadi sedang menyimpan, lihat dulu apakah catatannya sudah masuk sebelum mengulang.";

const messages: Record<string, string> = {
  "permission-denied":
    "Server menolak permintaan ini. Akun Anda mungkin tidak punya akses, atau masa langganan toko berakhir. Hubungi pemilik toko atau pengelola.",
  unavailable: uncertain,
  "deadline-exceeded": uncertain,
  unknown: uncertain,
  "resource-exhausted":
    "Batas pemakaian server sedang tercapai. Tunggu beberapa menit, lalu coba lagi. Jika tetap sama, hubungi pengelola.",
  "failed-precondition":
    "Server belum bisa memproses permintaan ini. Datanya mungkin baru berubah. Coba lagi, dan hubungi pengelola jika tetap sama.",
  "not-found":
    "Catatan ini tidak ditemukan di server. Kembali ke daftar, lalu pilih lagi.",
  unauthenticated: "Sesi Anda berakhir. Masuk lagi untuk melanjutkan.",
  aborted:
    "Catatan ini sedang diubah bersamaan dari tempat lain. Periksa isi terbarunya, lalu coba lagi.",
  "already-exists":
    "Catatan ini sudah ada di server. Periksa daftarnya sebelum mengulang.",
  "invalid-argument":
    "Ada isian yang tidak diterima server. Periksa lagi isiannya, lalu coba lagi.",
};

/** Kalimat untuk pengguna. Galat dari luar aplikasi dicatat utuh di konsol. */
export function errorText(error: unknown): string {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String(error.code).replace(/^firestore\//, "")
      : "";
  // Galat buatan aplikasi selalu `new Error("kalimat Indonesia")` tanpa kode.
  if (!code && error instanceof Error && error.name === "Error")
    return error.message;
  console.error("Galat asli:", error);
  return messages[code] ?? uncertain;
}
