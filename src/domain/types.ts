import type { Timestamp } from "../lib/time";
export type Role = "owner" | "kasir";
export interface Membership {
  role: Role;
  name: string;
  active: boolean;
}
export interface Customer {
  id: string;
  name: string;
  address: string;
  labels: string[];
  phone: string;
  notes: string;
  createdAt: Timestamp;
}
export interface Settings {
  name: string;
  address: string;
  phone: string;
  hours: string;
  terms: string;
  receivedTemplate: string;
  readyTemplate: string;
}
