import "server-only";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { isAdult } from "./age";
import { audit } from "./audit";
import { db, rows } from "./db";
import { DEMO_PEOPLE, seedDemo } from "./demo";
import { demoEnabled, type Mode } from "./mode";
import { canAdd, isStaff } from "./rules";
import type { Result, Role, Viewer } from "./types";

// A session is a random token in an httpOnly cookie; only its hash is stored.
export const SESSION_DAYS = 14;
const INVITE_DAYS = 7;
export const MIN_PASSWORD = 10;
const TRIES = 5;
const WINDOW_MINUTES = 15;

const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const newToken = () => randomBytes(32).toString("base64url");
const derive = promisify(scrypt) as (password: string, salt: Buffer, length: number) => Promise<Buffer>;
const isUuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${(await derive(password, salt, 64)).toString("hex")}`;
}

async function matches(password: string, stored: string) {
  const [salt, key] = stored.split(":");
  const expected = Buffer.from(key, "hex");
  return timingSafeEqual(await derive(password, Buffer.from(salt, "hex"), expected.length), expected);
}

export async function createSession(accountId: string): Promise<string> {
  rows(await db().from("sessions").delete().lt("expires_at", new Date().toISOString()));
  const token = newToken();
  rows(await db().from("sessions").insert({
    token_hash: hash(token),
    account_id: accountId,
    expires_at: new Date(Date.now() + SESSION_DAYS * 86_400_000).toISOString(),
  }));
  return token;
}

export async function endSession(token: string | undefined) {
  if (token) rows(await db().from("sessions").delete().eq("token_hash", hash(token)));
}

type AccountRow = {
  id: string; clinic_id: string; kind: Mode; role: Role; name: string; email: string | null; ward_id: string | null;
  patients: { birth_date: string } | { birth_date: string }[] | null;
};

/** The signed-in person, or null. A session only counts in the mode its account belongs to. */
export async function viewerFromToken(mode: Mode, token: string | undefined): Promise<Viewer | null> {
  if (!token || (mode === "demo" && !demoEnabled())) return null;
  const { data, error } = await db().from("sessions")
    .select("expires_at, accounts(id, clinic_id, kind, role, name, email, ward_id, patients(birth_date))")
    .eq("token_hash", hash(token)).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data || new Date(data.expires_at) <= new Date()) return null;
  const a = data.accounts as unknown as AccountRow | null;
  if (!a || a.kind !== mode) return null;
  const born = [a.patients].flat()[0]?.birth_date;
  return { accountId: a.id, clinicId: a.clinic_id, kind: a.kind, role: a.role, name: a.name, email: a.email, child: !!born && !isAdult(born), wardId: a.ward_id };
}

export const attemptKey = (email: string) => hash(`signin:${email.trim().toLowerCase()}`);

const WRONG = "That email and password don't match.";
let decoy: Promise<string> | undefined;

export async function signInWithPassword(email: string, password: string): Promise<Result<{ token: string; role: Role }>> {
  const address = email.trim().toLowerCase();
  const key = attemptKey(address);
  const tries = rows(await db().rpc("record_login_attempt", { p_key: key, p_window_minutes: WINDOW_MINUTES })) as unknown as number;
  if (tries > TRIES) return { ok: false, error: `Too many tries. Wait ${WINDOW_MINUTES} minutes and try again.` };

  const { data, error } = await db().from("accounts").select("id, role, password_hash")
    .eq("kind", "real").eq("email", address).maybeSingle();
  if (error) throw new Error(error.message);
  // Hash something either way, so the reply takes as long when there is no such account.
  const stored = data?.password_hash ?? (await (decoy ??= hashPassword(newToken())));
  const right = await matches(password, stored);
  if (!data?.password_hash || !right) return { ok: false, error: WRONG };

  rows(await db().from("login_attempts").delete().eq("key", key));
  return { ok: true, token: await createSession(data.id), role: data.role as Role };
}

/**
 * One-tap sign-in, demo only. `pick` is a sample person, or an account in the visitor's own copy.
 * The copy comes from the current demo session; without one, a new copy is made.
 */
export async function demoSignIn(pick: string, currentToken?: string): Promise<{ token: string; role: Role } | null> {
  if (!demoEnabled()) return null;
  const current = await viewerFromToken("demo", currentToken);
  const sample = DEMO_PEOPLE.some((p) => p.persona === pick);
  if (!sample && !(current && isUuid(pick))) return null;

  const clinicId = current?.clinicId ?? (await seedDemo());
  const { data, error } = await db().from("accounts").select("id, role")
    .eq("clinic_id", clinicId).eq("kind", "demo").eq(sample ? "persona" : "id", pick).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  await endSession(currentToken);
  return { token: await createSession(data.id), role: data.role as Role };
}

/** Throws the visitor's copy away and starts a fresh one, signed in as the same sample person. */
export async function resetDemo(viewer: Viewer): Promise<{ token: string; role: Role }> {
  if (viewer.kind !== "demo" || !demoEnabled()) throw new Error("Only demo data can be reset");
  const me = rows(await db().from("accounts").select("persona").eq("id", viewer.accountId).eq("kind", "demo").single());
  const clinicId = await seedDemo();
  const account = rows(await db().from("accounts").select("id, role")
    .eq("clinic_id", clinicId).eq("persona", me.persona ?? "dr-reyes").single());
  const token = await createSession(account.id);
  rows(await db().from("clinics").delete().eq("id", viewer.clinicId).eq("kind", "demo"));
  return { token, role: account.role as Role };
}

/** Makes a one-time link token for someone to set their password, first time or after forgetting it. */
export async function createInvite(viewer: Viewer, accountId: string): Promise<Result<{ token: string }>> {
  const no = { ok: false as const, error: "You can't make a link for this person." };
  if (!isStaff(viewer.role) || !isUuid(accountId) || accountId === viewer.accountId) return no;
  const { data: target, error } = await db().from("accounts").select("id, role, email")
    .eq("clinic_id", viewer.clinicId).eq("id", accountId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!target || !canAdd(viewer.role, target.role as Role)) return no;

  // Links for patients and caregivers are only for their own care team.
  if (target.role === "patient" || target.role === "caregiver") {
    const patientIds = target.role === "patient"
      ? [target.id]
      : rows(await db().from("caregivers").select("patient_id").eq("caregiver_id", target.id)).map((r) => r.patient_id);
    const mine = rows(await db().from("care_team").select("patient_id")
      .eq("staff_id", viewer.accountId).in("patient_id", patientIds));
    if (!mine.length) return no;
  }
  if (viewer.kind === "real" && !target.email) return { ok: false, error: "Add an email for this person first." };

  const token = newToken();
  rows(await db().from("invites").delete().eq("account_id", target.id));
  rows(await db().from("invites").insert({
    token_hash: hash(token),
    account_id: target.id,
    created_by: viewer.accountId,
    expires_at: new Date(Date.now() + INVITE_DAYS * 86_400_000).toISOString(),
  }));
  await audit(viewer, "invite created", target.role === "patient" ? target.id : null);
  return { ok: true, token };
}

/** Who a link is for. Looking does not use it up, because chat apps open links to preview them. */
export async function peekInvite(mode: Mode, token: string) {
  if (mode === "demo" && !demoEnabled()) return null;
  const { data, error } = await db().from("invites")
    .select("expires_at, used_at, accounts(name, email, role, kind)")
    .eq("token_hash", hash(token)).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data || data.used_at || new Date(data.expires_at) <= new Date()) return null;
  const a = data.accounts as unknown as { name: string; email: string | null; role: Role; kind: Mode } | null;
  return a && a.kind === mode ? { name: a.name, email: a.email, role: a.role } : null;
}

/** Uses a link: sets the password (demo accounts have none) and signs the person in. */
export async function acceptInvite(mode: Mode, token: string, password: string | null): Promise<Result<{ token: string; role: Role }>> {
  const gone = { ok: false as const, error: "This link has already been used or has expired. Ask your care team for a new one." };
  const invite = await peekInvite(mode, token);
  if (!invite) return gone;
  if (mode === "real" && (!password || password.length < MIN_PASSWORD || password.length > 200))
    return { ok: false, error: `Use a password with at least ${MIN_PASSWORD} characters.` };

  const stored = mode === "real" ? await hashPassword(password!) : null;
  const accountId = rows(await db().rpc("accept_invite", { p_token_hash: hash(token), p_password_hash: stored })) as unknown as string | null;
  // The database answers with nothing (an empty list here) when the link was used a moment ago.
  if (typeof accountId !== "string") return gone;
  if (invite.email) rows(await db().from("login_attempts").delete().eq("key", attemptKey(invite.email)));
  return { ok: true, token: await createSession(accountId), role: invite.role };
}

/** Who the demo picker offers: everyone in the visitor's own copy, or the sample people before they have one. */
export async function demoAccounts(currentToken?: string): Promise<{ pick: string; name: string; role: Role; current: boolean; child: boolean; ward: string }[]> {
  const current = await viewerFromToken("demo", currentToken);
  if (!current) return DEMO_PEOPLE.map((p) => ({ pick: p.persona, name: p.name, role: p.role, current: false, child: p.persona === "miko", ward: p.ward ?? "" }));
  const found = rows(await db().from("accounts").select("id, name, role, patients(birth_date), wards(name)").eq("clinic_id", current.clinicId).order("created_at").order("name"));
  return found.map((a) => {
    const born = [a.patients as AccountRow["patients"]].flat()[0]?.birth_date;
    const ward = [a.wards as unknown as { name: string } | { name: string }[] | null].flat()[0]?.name ?? "";
    return { pick: a.id, name: a.name, role: a.role as Role, current: a.id === current.accountId, child: !!born && !isAdult(born), ward };
  });
}
