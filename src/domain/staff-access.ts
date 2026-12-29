import type { Timestamp } from "../lib/time";
import type { Role } from "./types";

export interface StaffInvite {
  id: string;
  name: string;
  status: "open" | "claimed" | "approved" | "rejected" | "revoked";
  expiresAt: Timestamp;
  /** Akun yang memakai undangan ini, kosong bila belum ada. */
  userId: string;
  claimedAt: Timestamp | null;
}
export interface StaffMember {
  id: string;
  name: string;
  role: Role;
  state: "active" | "waiting" | "rejected" | "inactive";
  contact: string;
  verified: boolean;
}
/** Undangan seperti yang dilihat calon kasir. */
export interface Invitation {
  storeName: string;
  name: string;
  status: StaffInvite["status"];
  expiresAt: Timestamp;
}
