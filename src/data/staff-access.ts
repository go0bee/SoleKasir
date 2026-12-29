import { api } from "./client";
import { guard } from "./guard";
import { toInvite, toMember } from "./api-map";
import type { ApiInvite, ApiMember } from "./api-map";
import { Timestamp } from "../lib/time";
import type { Invitation } from "../domain/staff-access";

export async function listMembers() {
  guard(true);
  return (await api.all<ApiMember>("/members")).map(toMember);
}
export async function listInvites() {
  guard(true);
  return (await api.all<ApiInvite>("/invites")).map(toInvite);
}
/** Token undangan hanya ada di jawaban ini; server cuma menyimpan sidiknya. */
export async function createInvite(name: string, employeeId: string) {
  guard(true);
  if (!name.trim()) throw new Error("Isi nama kasir.");
  const row = await api.post<ApiInvite & { token: string }>("/invites", {
    name: name.trim(),
    employee_id: employeeId || null,
  });
  return { ...toInvite(row), token: row.token };
}
export async function revokeInvite(id: string) {
  guard(true);
  await api.post(`/invites/${id}/revoke`);
}
export async function rejectInvite(id: string) {
  guard(true);
  await api.post(`/invites/${id}/reject`);
}
export async function setMemberActive(id: string, active: boolean) {
  guard(true);
  await api.post(`/members/${id}/${active ? "activate" : "deactivate"}`);
}

/* Dipakai calon kasir, yang belum punya toko */
interface ApiInvitation {
  store_name: string;
  name: string;
  status: Invitation["status"];
  expires_at: string;
}
const toInvitation = (row: ApiInvitation): Invitation => ({
  storeName: row.store_name,
  name: row.name,
  status: row.status,
  expiresAt: Timestamp.parse(row.expires_at),
});
export const openInvitation = async (token: string) =>
  toInvitation(await api.post<ApiInvitation>("/invitation", { token }));
export const joinStore = async (token: string) =>
  toInvitation(await api.post<ApiInvitation>("/invitation/join", { token }));
