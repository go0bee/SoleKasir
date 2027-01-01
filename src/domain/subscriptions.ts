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
export type PlanFeature = "payroll" | "loyalty" | "delivery";
export const planFeatures: PlanFeature[] = ["payroll", "loyalty", "delivery"];
export interface StorePlan {
  id: string;
  code: string;
  name: string;
  /** null: tanpa batas. */
  maxOutlets: number | null;
  features: PlanFeature[];
}
export interface Subscription {
  /** expired: toko hanya bisa dilihat. suspended: toko tertutup. */
  access: "active" | "expired" | "suspended";
  /** Hari terakhir (WIB) seperti 2026-12-31, atau kosong bila tanpa batas waktu. */
  expiresOn: string;
  /** Hari terakhir setelah masa tenggang, atau kosong. */
  worksUntil: string;
  trial: boolean;
  /** null: toko tanpa paket, semua fitur tanpa batas. */
  plan: StorePlan | null;
  reason: string;
}
