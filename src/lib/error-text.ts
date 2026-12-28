import { ApiError } from "./api";
/** Dipakai bila hasilnya tidak diketahui: catatan bisa saja sudah masuk. */
const uncertain =
  "Jawaban server belum diterima. Periksa internet. Jika tadi sedang menyimpan, lihat dulu apakah catatannya sudah masuk sebelum mengulang.";
const missing =
    "Catatan ini tidak ditemukan di server. Kembali ke daftar, lalu pilih lagi.",
  changed =
    "Status catatan ini sudah berubah di server. Periksa isi terbarunya, lalu coba lagi.",
  fields =
    "Ada isian yang tidak diterima server. Periksa lagi isiannya, lalu coba lagi.";

/** Kode galat API backend. */
const messages: Record<string, string> = {
  unavailable: uncertain,
  INTERNAL_ERROR: uncertain,
  API_UNREACHABLE:
    "Alamat server data belum benar atau layanannya belum tersedia. Hubungi pengelola.",
  UNAUTHENTICATED: "Sesi Anda berakhir. Masuk lagi untuk melanjutkan.",
  USER_NOT_REGISTERED:
    "Akun ini belum terhubung ke toko, atau aksesnya dimatikan. Hubungi pengelola.",
  PERMISSION_DENIED:
    "Akun Anda tidak punya akses untuk tindakan ini. Minta pemilik toko melakukannya.",
  STORE_ACCESS_DENIED: "Akun Anda tidak punya akses ke toko ini.",
  STORE_REQUIRED: "Toko belum dipilih. Muat ulang halaman ini.",
  STORE_NOT_FOUND: "Toko tidak ditemukan di server.",
  SUBSCRIPTION_INACTIVE:
    "Masa langganan toko berakhir atau ditangguhkan. Hubungi pengelola SoleKasir.",
  RATE_LIMITED: "Permintaan terlalu rapat. Tunggu sebentar, lalu coba lagi.",
  VALIDATION_FAILED: fields,
  INVALID_PARAMETER: fields,
  IDEMPOTENCY_KEY_REUSED:
    "Isian berubah setelah percobaan sebelumnya terkirim. Periksa dulu apakah catatannya sudah masuk, lalu mulai dari formulir baru.",

  ORDER_NOT_FOUND: "Order ini tidak ditemukan di server.",
  ORDER_ITEM_NOT_FOUND: missing,
  ORDER_STATUS_CONFLICT: changed,
  ORDER_NOT_PAID: "Lunasi order ini sebelum barang diambil.",
  ORDER_CLOSED:
    "Order yang sudah diambil atau dibatalkan tidak bisa menerima pembayaran.",
  ORDER_CANCELLED: "Order ini sudah dibatalkan.",
  ORDER_ALREADY_COLLECTED: "Barang order ini sudah diambil.",
  ORDER_BALANCE_EXCEEDED: "Pembayaran melebihi sisa tagihan.",
  ORDER_AMOUNT_TOO_LARGE: "Nilai order melebihi batas 100 juta rupiah.",
  DISCOUNT_TOO_LARGE: "Diskon melebihi subtotal.",
  PROMOTION_NOT_FOUND: "Promo ini tidak ditemukan. Pilih promo lain.",
  PROMOTION_NOT_APPLICABLE:
    "Promo ini belum memenuhi syarat atau masa berlakunya sudah lewat.",
  CATALOG_ITEM_NOT_FOUND:
    "Ada layanan atau produk yang sudah tidak tersedia di katalog.",
  CATALOG_KIND_FIXED: "Jenis item katalog tidak bisa diganti.",
  CUSTOMER_NOT_FOUND: "Pelanggan ini tidak ditemukan di server.",
  CUSTOMER_PHONE_TAKEN:
    "Nomor WhatsApp sudah terdaftar. Cari dan pilih pelanggan tersebut.",

  PAYMENT_NOT_FOUND: "Pembayaran ini tidak ditemukan di server.",
  PAYMENT_ALREADY_REFUNDED:
    "Pembayaran ini sudah pernah direfund, jadi tidak bisa dikoreksi.",
  PAYMENT_ALREADY_VOIDED: "Pembayaran ini sudah dikoreksi.",
  PAYMENT_NOT_REVERSIBLE:
    "Hanya pembayaran masuk yang bisa direfund atau dikoreksi.",
  REFUND_EXCEEDS_PAYMENT:
    "Refund melebihi sisa pembayaran yang bisa dikembalikan.",
  SHIFT_NOT_OPEN: "Buka shift di outlet ini sebelum mencatat uang tunai.",
  SHIFT_ALREADY_OPEN: "Outlet ini sudah punya shift yang terbuka.",
  SHIFT_ALREADY_CLOSED: "Shift ini sudah ditutup.",
  SHIFT_NOT_FOUND: "Shift ini tidak ditemukan di server.",
  SHIFT_NOT_YOURS:
    "Shift ini dibuka orang lain. Minta pembukanya atau pemilik toko menutupnya.",
  OUTLET_HAS_OPEN_SHIFT: "Tutup shift outlet ini dulu.",
  OUTLET_NOT_FOUND: "Outlet ini tidak ditemukan atau sudah nonaktif.",
  EXPENSE_NOT_FOUND: missing,

  STOCK_ITEM_NOT_FOUND: "Barang stok ini tidak ditemukan di server.",
  STOCK_ALREADY_TRACKED: "Stok produk ini sudah dilacak.",
  STOCK_KIND_FIXED: "Jenis barang stok tidak bisa diganti.",
  STOCK_UNCHANGED: "Jumlahnya sama dengan catatan saat ini.",
  RECIPE_NEEDS_SERVICE: "Takaran hanya bisa diatur untuk layanan.",
  EMPLOYEE_NOT_FOUND: "Karyawan ini tidak ditemukan di server.",
  WORK_NOT_FOUND: "Pekerjaan ini belum dibagikan ke siapa pun.",
  WORK_FINISHED:
    "Pekerjaan ini sudah selesai, jadi petugasnya tidak bisa diganti.",
  PAYROLL_CHANGED:
    "Pekerjaan atau komponen gaji baru saja berubah. Hitungannya sudah diperbarui, periksa lagi sebelum mengunci.",
  PAYROLL_PERIOD_OPEN:
    "Bulannya belum selesai, jadi gajinya belum bisa dikunci.",
  PAYROLL_STATUS_CONFLICT: changed,
  REPORT_PERIOD_INVALID: "Pilih periode laporan yang benar, paling lama 366 hari.",

  APPLICANT_HAS_STORE: "Akun ini sudah terhubung dengan toko.",
  APPLICANT_INACTIVE: "Akun pemohon ini sudah dimatikan.",
  APPLICATION_NOT_FOUND: "Pendaftaran tidak ditemukan.",
  APPLICATION_REVIEWED: "Pendaftaran ini sudah ditinjau.",
};
/** Nama isian untuk pengguna; isian lain cukup dengan kalimat umum. */
const fieldNames: Record<string, string> = {
  name: "nama",
  phone: "nomor telepon",
  email: "email",
  address: "alamat",
  business_name: "nama usaha",
  notes: "catatan",
  reason: "alasan",
  amount: "nominal",
  tendered: "uang diterima",
  due_at: "janji selesai",
  labels: "label",
  category: "kategori",
  description: "deskripsi",
  price: "harga",
  cost: "harga pokok",
  code: "kode promo",
  starts_on: "tanggal mulai",
  ends_on: "tanggal akhir",
  expires_on: "tanggal masa aktif",
  employee_id: "petugas",
  outlet_id: "outlet",
  customer_id: "pelanggan",
  method: "cara bayar",
  quantity: "jumlah",
  roles: "peran",
  adjustments: "penyesuaian gaji",
};

/** Kalimat untuk pengguna. Galat dari luar aplikasi dicatat utuh di konsol. */
export function errorText(error: unknown): string {
  // Galat buatan aplikasi selalu `new Error("kalimat Indonesia")` tanpa kode.
  if (error instanceof Error && error.name === "Error" && !("code" in error))
    return error.message;
  console.error("Galat asli:", error);
  if (!(error instanceof ApiError)) return uncertain;
  if (error.code === "VALIDATION_FAILED") {
    const names = [
      ...new Set(
        error.fields
          .map((field) => fieldNames[field.split(/[.[]/).at(-1)!])
          .filter(Boolean),
      ),
    ];
    if (names.length)
      return `Server belum menerima isian ${names.join(", ")}. Periksa lagi, lalu coba lagi.`;
  }
  return (
    messages[error.code] ||
    (error.status >= 400 && error.status < 500
      ? "Server menolak permintaan ini. Periksa isiannya, dan hubungi pengelola jika tetap sama."
      : uncertain)
  );
}
