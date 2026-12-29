import type { Timestamp } from "../lib/time";
import type { Settings } from "./types";

/** Isi nota yang digambar di perangkat untuk unduhan PNG dan PDF. */
export interface InvoiceSnapshot {
  store: Pick<Settings, "name" | "address" | "phone" | "hours" | "terms">;
  number: string;
  date: Timestamp;
  dueAt: Timestamp | null;
  outletName: string;
  /** Cara barang datang dan kembali. */
  channel: string;
  dropPointName: string;
  deliveryAddress: string;
  deliveryFee: number;
  notes: string;
  customerName: string;
  items: {
    description: string;
    serviceName: string;
    quantity: number;
    unitPrice: number;
    price: number;
  }[];
  subtotal: number;
  discount: number;
  discountLabel: string;
  total: number;
  paid: number;
  balance: number;
  cancelled: boolean;
  collected: boolean;
}
