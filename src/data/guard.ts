import { useSession } from "../stores/session";
/** Pesan lebih cepat di layar; izin sebenarnya tetap diperiksa server. */
export function guard(owner = false) {
  const session = useSession();
  if (!session.user || !session.member || !session.accessValid)
    throw new Error("Sesi Anda berakhir. Masuk lagi untuk melanjutkan.");
  if (!session.online)
    throw new Error("Anda offline. Sambungkan internet terlebih dahulu.");
  if (owner && !session.owner)
    throw new Error("Bagian ini hanya untuk pemilik toko.");
}
