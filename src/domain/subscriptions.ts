import type { Timestamp } from "../lib/time";
export interface RegistrationInput {
  name: string;
  email: string;
  phone: string;
  businessName: string;
  address: string;
}
export interface SignupRequest extends RegistrationInput {
  id: string;
  status: "pending" | "approved" | "rejected";
  storeId: string;
  reason: string;
  createdAt: Timestamp;
  reviewedAt: Timestamp | null;
}
export interface Subscription {
  status: "active" | "suspended";
  /** Akhir hari terakhir (WIB), atau null bila tanpa batas waktu. */
  expiresAt: Timestamp | null;
  reason: string;
}
