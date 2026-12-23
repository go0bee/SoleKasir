import {
  collection,
  doc,
  getDocFromServer,
  getDocsFromServer,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from "firebase/firestore";
import type { Firestore } from "firebase/firestore";
import type { Context } from "./transactions";
import type { Membership } from "../domain/types";
import type { StaffInvite, StaffMember } from "../domain/staff-access";
import { INVITE_VALID_HOURS } from "../domain/staff-access";
import { randomToken } from "../lib/token";
import { auth, db, storeId } from "../lib/firebase";
import { useSession } from "../stores/session";

const offline = () =>
  typeof navigator !== "undefined" && navigator.onLine === false;

/** Pengelolaan akses oleh pemilik toko. */
export function createStaffAccessOperations(ctx: Context) {
  const ref = (path: string) => doc(ctx.db, `stores/${ctx.storeId}/${path}`),
    col = (path: string) => collection(ctx.db, `stores/${ctx.storeId}/${path}`);
  const guard = () => {
    if (offline())
      throw new Error("Anda offline. Sambungkan internet sebelum menyimpan.");
    if (ctx.role !== "owner")
      throw new Error("Bagian ini hanya untuk pemilik toko.");
  };
  async function listMembers() {
    guard();
    const snap = await getDocsFromServer(col("members"));
    return snap.docs
      .map((d) => ({ id: d.id, ...d.data() }) as StaffMember)
      .sort((a, b) => a.name.localeCompare(b.name, "id"));
  }
  async function listInvites() {
    guard();
    const snap = await getDocsFromServer(
      query(col("posStaffInvites"), orderBy("createdAt", "desc"), limit(200)),
    );
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as StaffInvite);
  }
  /** Hasilnya token; tautannya hanya ditampilkan kepada pemilik. */
  async function createInvite(name: string, employeeId = "") {
    guard();
    if (!name.trim() || name.trim().length > 160)
      throw new Error("Isi nama kasir, maksimal 160 huruf.");
    const settings = await getDocFromServer(ref("settings/general"));
    if (!settings.exists())
      throw new Error("Lengkapi Pengaturan toko sebelum mengundang kasir.");
    const token = randomToken();
    await setDoc(ref(`posStaffInvites/${token}`), {
      name: name.trim(),
      employeeId,
      storeName: settings.data().name,
      status: "open",
      claimedBy: "",
      claimedContact: "",
      claimedVerified: false,
      claimedAt: null,
      createdAt: serverTimestamp(),
      createdBy: ctx.uid,
      expiresAt: Timestamp.fromMillis(
        Date.now() + INVITE_VALID_HOURS * 3600000,
      ),
    });
    return token;
  }
  async function revokeInvite(token: string) {
    guard();
    await updateDoc(ref(`posStaffInvites/${token}`), { status: "revoked" });
  }
  async function rejectInvite(token: string) {
    guard();
    await updateDoc(ref(`posStaffInvites/${token}`), { status: "rejected" });
  }
  async function setActive(uid: string, active: boolean) {
    guard();
    await runTransaction(ctx.db, async (tx) => {
      const member = await tx.get(ref(`members/${uid}`));
      if (!member.exists() || member.data().role !== "kasir")
        throw new Error("Akses ini tidak bisa diubah dari sini.");
      const inviteId = member.data().inviteId as string | undefined,
        invite = inviteId
          ? await tx.get(ref(`posStaffInvites/${inviteId}`))
          : null;
      tx.update(ref(`members/${uid}`), { active });
      if (active && invite?.data()?.status === "claimed")
        tx.update(ref(`posStaffInvites/${inviteId}`), { status: "approved" });
    });
  }
  return {
    listMembers,
    listInvites,
    createInvite,
    revokeInvite,
    rejectInvite,
    setActive,
  };
}

/** Sisi kasir: berjalan sebelum akun punya akses ke toko mana pun. */
export function createJoinOperations({
  db: database,
  uid,
  contact,
  verified,
}: {
  db: Firestore;
  uid: string;
  contact: string;
  verified: boolean;
}) {
  const inviteRef = (store: string, token: string) =>
      doc(database, `stores/${store}/posStaffInvites/${token}`),
    memberRef = (store: string) =>
      doc(database, `stores/${store}/members/${uid}`);
  async function readInvite(store: string, token: string) {
    try {
      const snap = await getDocFromServer(inviteRef(store, token));
      if (snap.exists() && snap.data().status === "open")
        return { id: snap.id, ...snap.data() } as StaffInvite;
    } catch (error) {
      if ((error as { code?: string }).code !== "permission-denied") throw error;
    }
    return null;
  }
  async function ownMembership(store: string) {
    const snap = await getDocFromServer(memberRef(store));
    return snap.exists()
      ? (snap.data() as Membership & { inviteId?: string })
      : null;
  }
  /** Alasan akun ini tidak bisa bergabung, atau kosong. Rules tetap penentunya. */
  async function blocker(store: string) {
    const [admin, application, account] = await Promise.all(
      ["platformAdmins", "applications", "accounts"].map((name) =>
        getDocFromServer(doc(database, `${name}/${uid}`)),
      ),
    );
    if (admin!.exists())
      return "Akun pengelola SoleKasir tidak bisa menjadi kasir. Pakai akun lain.";
    const current = (account!.data()?.storeId as string | undefined) ?? "main",
      member = await ownMembership(current);
    if (member?.role === "owner")
      return "Akun pemilik toko tidak bisa menjadi kasir di toko lain. Pakai akun lain.";
    if (member?.active)
      return "Akun ini masih aktif di toko lain. Minta pemilik toko itu menonaktifkannya dulu, atau pakai akun lain.";
    if (application!.exists() && application!.data()!.status !== "rejected")
      return "Akun ini sedang dipakai untuk mendaftarkan usaha. Pakai akun lain.";
    if (member && !account!.exists())
      return "Akun ini sudah pernah terdaftar di toko lain. Pakai akun lain, atau hubungi pengelola.";
    if (current === store && member)
      return "Akun ini sudah terdaftar di toko ini.";
    return "";
  }
  async function join(store: string, token: string) {
    if (offline())
      throw new Error("Anda offline. Sambungkan internet lalu coba lagi.");
    if (!contact)
      throw new Error("Akun ini belum punya email atau nomor telepon.");
    try {
      await runTransaction(database, async (tx) => {
        const invite = await tx.get(inviteRef(store, token));
        if (!invite.exists()) throw new Error("Undangan tidak ditemukan.");
        tx.update(inviteRef(store, token), {
          status: "claimed",
          claimedBy: uid,
          claimedContact: contact,
          claimedVerified: verified,
          claimedAt: serverTimestamp(),
        });
        tx.set(memberRef(store), {
          role: "kasir",
          name: invite.data().name,
          active: false,
          inviteId: token,
        });
        tx.set(doc(database, `accounts/${uid}`), { storeId: store });
      });
    } catch (error) {
      // Jawaban server bisa hilang padahal sudah tersimpan.
      const member = await ownMembership(store).catch(() => null);
      if (member?.inviteId === token) return;
      if ((error as { code?: string }).code !== "permission-denied") throw error;
      throw new Error(
        (await blocker(store).catch(() => "")) ||
          "Undangan ini tidak berlaku lagi. Minta tautan baru kepada pemilik toko.",
      );
    }
  }
  return { readInvite, ownMembership, blocker, join };
}

export function staffAccess() {
  const session = useSession();
  if (
    !session.online ||
    !session.user ||
    !session.member ||
    !session.accessValid
  )
    throw new Error("Akses toko tidak aktif atau perangkat offline.");
  return createStaffAccessOperations({
    db,
    storeId,
    uid: session.user.uid,
    role: session.member.role,
  });
}
/** Kontak dibaca dari token terbaru karena rules mencocokkannya dengan token itu. */
export async function joinAccess() {
  const user = auth.currentUser;
  if (!user) throw new Error("Masuk dulu untuk membuka undangan.");
  const { claims } = await user.getIdTokenResult(true),
    email = String(claims.email || ""),
    contact = email || String(claims.phone_number || "");
  return {
    contact,
    ...createJoinOperations({
      db,
      uid: user.uid,
      contact,
      verified: email ? claims.email_verified === true : !!contact,
    }),
  };
}
