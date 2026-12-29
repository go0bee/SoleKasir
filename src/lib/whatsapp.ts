/** Nomor bebas tulis (08…, +62 …) menjadi alamat WhatsApp. */
export function whatsAppUrl(phone: string, text = "") {
  const digits = phone.replace(/\D/g, "").replace(/^0/, "62");
  return (
    `https://wa.me/${digits}` + (text ? `?text=${encodeURIComponent(text)}` : "")
  );
}
