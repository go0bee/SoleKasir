import type { Timestamp } from "../lib/time";
import type { Settings } from "./types";

/** Isi nota yang digambar di perangkat untuk unduhan PNG dan PDF. */
export interface InvoiceSnapshot {
  store: Pick<Settings, "name" | "address" | "phone" | "hours" | "terms">;
  number: string;
  date: Timestamp;
  dueAt: Timestamp | null;
  outletName: string;
  notes: string;
  customerName: string;
  items: { description: string; serviceName: string; price: number }[];
  subtotal: number;
  discount: number;
  total: number;
  paid: number;
  balance: number;
  cancelled: boolean;
  collected: boolean;
}
