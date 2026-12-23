import type { Timestamp } from "firebase/firestore";
import type { Membership } from "./types";
/** Rules menerima paling lama 24 jam; sisanya untuk jam perangkat yang meleset. */
export const INVITE_VALID_HOURS = 23;
export interface StaffInvite {
  id: string;
  name: string;
  employeeId: string;
  storeName: string;
  status: "open" | "claimed" | "approved" | "rejected" | "revoked";
  claimedBy: string;
  claimedContact: string;
  claimedVerified: boolean;
  claimedAt: Timestamp | null;
  createdAt: Timestamp;
  createdBy: string;
  expiresAt: Timestamp;
}
export interface StaffMember extends Membership {
  id: string;
  inviteId?: string;
}
/** Kasir undangan yang belum diputuskan pemilik dibedakan dari yang dinonaktifkan. */
export function accessState(
  member: StaffMember,
  invites: StaffInvite[],
): "active" | "waiting" | "rejected" | "inactive" {
  if (member.active) return "active";
  const status = invites.find((entry) => entry.id === member.inviteId)?.status;
  return status === "claimed"
    ? "waiting"
    : status === "rejected"
      ? "rejected"
      : "inactive";
}
