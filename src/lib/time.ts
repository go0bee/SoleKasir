/** Titik waktu yang dipakai seluruh aplikasi; API mengirimnya sebagai teks RFC 3339. */
export class Timestamp {
  private constructor(readonly millis: number) {}
  static fromMillis(millis: number) {
    return new Timestamp(millis);
  }
  static now() {
    return new Timestamp(Date.now());
  }
  static parse(value: string) {
    const millis = Date.parse(value);
    if (!Number.isFinite(millis)) throw new Error("Tanggal tidak valid.");
    return new Timestamp(millis);
  }
  toMillis() {
    return this.millis;
  }
  toDate() {
    return new Date(this.millis);
  }
  toJSON() {
    return this.toDate().toISOString();
  }
}
