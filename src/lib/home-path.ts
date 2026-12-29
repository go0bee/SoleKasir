import { readInvite } from "./invite-link";
/** Tujuan setelah masuk: selalu alamat tetap di aplikasi ini. */
export function homePath(session: {
  member: unknown;
  accessState: string;
  platformAdmin: boolean;
}) {
  if (session.member && session.accessState === "active") return "/app";
  if (session.platformAdmin) return "/admin/subscriptions";
  return readInvite() ? "/join" : "/pending";
}
