import "server-only";
import { ageOn } from "./age";
import { audit } from "./audit";
import { db, rows } from "./db";
import { canSee, listStaff, visibleIds } from "./people";
import type { Routine } from "./routine";
import { getPublished } from "./routines";
import { isStaff } from "./rules";
import type { Person, Result, Viewer } from "./types";

export type Status = "requested" | "offered" | "booked" | "seen" | "noted" | "cancelled";
export type Viewing = "receiver" | "team" | "family";

/** Exactly what the new doctor gets to see about the patient. */
export type Shared = {
  name: string; age: number; foodAllergies: string[]; medicineAllergies: string; version: number; routine: Routine | null;
};

export type Referral = {
  id: string; viewing: Viewing; patientId: string; patient: string; from: string; to: string; reason: string; status: Status;
  times: string[]; chosen: string | null; chosenBy: string; mine: boolean;
  /** For the family before they pick: what would be shared right now. */
  preview: Shared | null;
  shared: Shared | null;
  note: string | null; noteSeen: boolean;
};

type Row = {
  id: string; patient_id: string; from_id: string; from_name: string; to_id: string; to_name: string; reason: string; status: Status;
  times: string[]; chosen: string | null; chosen_by_name: string | null; shared: Shared | null; note: string | null; note_seen_at: string | null;
};

const NO = { ok: false as const, error: "You don't have access to do that." };
const CHANGED = { ok: false as const, error: "This referral has changed. Reload the page." };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MONTHS_AHEAD = 6 * 30 * 86_400_000;

const rowOf = async (viewer: Viewer, id: string): Promise<Row | null> =>
  UUID.test(id)
    ? ((rows(await db().from("referrals").select("*").eq("clinic_id", viewer.clinicId).eq("id", id))[0] as Row) ?? null)
    : null;

/** How this person is connected to a referral, or null if they aren't. */
async function relation(viewer: Viewer, row: Row): Promise<Viewing | null> {
  if (isStaff(viewer.role)) {
    if (row.to_id === viewer.accountId) return row.status === "cancelled" ? null : "receiver";
    return (await canSee(viewer, row.patient_id)) ? "team" : null;
  }
  // A patient under 18 leaves this to their caregiver.
  if (viewer.child || row.status === "cancelled") return null;
  return (await canSee(viewer, row.patient_id)) ? "family" : null;
}

/** Read straight from the record, for callers who have already been allowed to see this referral. */
async function patientBasics(clinicId: string, patientId: string) {
  const [account] = rows(await db().from("accounts").select("name").eq("clinic_id", clinicId).eq("id", patientId));
  const [record] = rows(await db().from("patients").select("birth_date, food_allergies, medicine_allergies").eq("clinic_id", clinicId).eq("id", patientId));
  return {
    name: account.name as string, age: ageOn(record.birth_date as string),
    foodAllergies: record.food_allergies as string[], medicineAllergies: record.medicine_allergies as string,
  };
}

async function currentShare(viewer: Viewer, patientId: string): Promise<Shared> {
  const published = await getPublished(viewer, patientId);
  return { ...(await patientBasics(viewer.clinicId, patientId)), version: published?.version ?? 0, routine: published?.routine ?? null };
}

export async function getReferral(viewer: Viewer, id: string): Promise<Referral | null> {
  const row = await rowOf(viewer, id);
  const viewing = row && (await relation(viewer, row));
  if (!row || !viewing) return null;
  const basics = await patientBasics(viewer.clinicId, row.patient_id);
  return {
    id: row.id, viewing, patientId: row.patient_id, patient: basics.name, from: row.from_name, to: row.to_name,
    reason: row.reason, status: row.status, times: row.times, chosen: row.chosen, chosenBy: row.chosen_by_name ?? "",
    mine: row.from_id === viewer.accountId,
    preview: viewing === "family" && row.status === "offered" ? await currentShare(viewer, row.patient_id) : null,
    shared: viewing === "family" ? null : row.shared,
    // The note is between doctors and the care team.
    note: viewing === "family" ? null : row.note,
    noteSeen: !!row.note_seen_at,
  };
}

export type ReferralRow = {
  id: string; viewing: Viewing; patientId: string; patient: string; from: string; to: string; reason: string; status: Status; chosen: string | null;
  /** A note came back to this doctor and they haven't read it. */
  newNote: boolean;
};

/** Referrals sent to this doctor, plus those about patients they can see. */
export async function listReferrals(viewer: Viewer): Promise<ReferralRow[]> {
  if (viewer.child) return [];
  const staff = isStaff(viewer.role);
  const ids = await visibleIds(viewer);
  const [about, received] = await Promise.all([
    ids.length
      ? db().from("referrals").select("*").eq("clinic_id", viewer.clinicId).in("patient_id", ids).order("created_at", { ascending: false })
      : Promise.resolve({ data: [], error: null }),
    staff
      ? db().from("referrals").select("*").eq("clinic_id", viewer.clinicId).eq("to_id", viewer.accountId).neq("status", "cancelled").order("created_at", { ascending: false })
      : Promise.resolve({ data: [], error: null }),
  ]);
  const incoming = rows(received) as unknown as Row[];
  const others = (rows(about) as unknown as Row[]).filter((r) => !incoming.some((i) => i.id === r.id) && (staff || r.status !== "cancelled"));
  const all = [...incoming, ...others];
  if (!all.length) return [];
  const names = rows(await db().from("accounts").select("id, name").eq("clinic_id", viewer.clinicId).in("id", all.map((r) => r.patient_id)));
  return all.map((r) => ({
    id: r.id,
    viewing: incoming.includes(r) ? "receiver" : staff ? "team" : "family",
    patientId: r.patient_id,
    patient: names.find((n) => n.id === r.patient_id)?.name ?? "Patient",
    from: r.from_name, to: r.to_name, reason: r.reason, status: r.status, chosen: r.chosen,
    newNote: r.from_id === viewer.accountId && r.status === "noted" && !r.note_seen_at,
  }));
}

/** What is waiting on this person. */
export async function referralCounts(viewer: Viewer): Promise<{ toDo: number; notes: number; toPick: number }> {
  if (isStaff(viewer.role)) {
    const [mine, noted] = await Promise.all([
      db().from("referrals").select("id").eq("clinic_id", viewer.clinicId).eq("to_id", viewer.accountId).in("status", ["requested", "booked", "seen"]),
      db().from("referrals").select("id").eq("clinic_id", viewer.clinicId).eq("from_id", viewer.accountId).eq("status", "noted").is("note_seen_at", null),
    ]);
    return { toDo: rows(mine).length, notes: rows(noted).length, toPick: 0 };
  }
  const ids = viewer.child ? [] : await visibleIds(viewer);
  const waiting = ids.length
    ? rows(await db().from("referrals").select("id").eq("clinic_id", viewer.clinicId).in("patient_id", ids).eq("status", "offered")).length
    : 0;
  return { toDo: 0, notes: 0, toPick: waiting };
}

/** Doctors this patient could be referred to. */
export async function referralTargets(viewer: Viewer, patientId: string): Promise<Person[]> {
  if (viewer.role !== "doctor" || !(await canSee(viewer, patientId))) return [];
  const team = rows(await db().from("care_team").select("staff_id").eq("clinic_id", viewer.clinicId).eq("patient_id", patientId)).map((t) => t.staff_id);
  return (await listStaff(viewer)).filter((s) => s.role === "doctor" && s.id !== viewer.accountId && !team.includes(s.id));
}

export async function createReferral(viewer: Viewer, patientId: string, toId: string, reason: string): Promise<Result<{ id: string }>> {
  const to = (await referralTargets(viewer, patientId)).find((d) => d.id === toId);
  if (!to) return NO;
  const text = reason.trim();
  if (!text || text.length > 600) return { ok: false, error: "Write a short reason, up to 600 characters." };
  const { data, error } = await db().from("referrals").insert({
    clinic_id: viewer.clinicId, patient_id: patientId, from_id: viewer.accountId, from_name: viewer.name,
    to_id: to.id, to_name: to.name, reason: text,
  }).select("id").single();
  if (error?.code === "23505") return { ok: false, error: `There is already an open referral to ${to.name}.` };
  if (error) throw new Error(error.message);
  await audit(viewer, "referred", patientId, to.name);
  return { ok: true, id: data.id };
}

/** Changes a referral only if it is still in one of the expected states, so two taps can't both win. */
async function move(viewer: Viewer, row: Row, from: Status[], change: Record<string, unknown>, action: string): Promise<Result> {
  const moved = rows(await db().from("referrals").update(change).eq("id", row.id).in("status", from).select("id"));
  if (!moved.length) return CHANGED;
  await audit(viewer, action, row.patient_id);
  return { ok: true };
}

export async function offerTimes(viewer: Viewer, id: string, times: string[]): Promise<Result> {
  const row = await rowOf(viewer, id);
  if (!row || (await relation(viewer, row)) !== "receiver") return NO;
  const now = Date.now();
  const stamps = [...new Set(times.map((t) => Date.parse(t)))];
  if (!stamps.length || stamps.length > 3) return { ok: false, error: "Offer one to three times." };
  if (!stamps.every((t) => t > now && t < now + MONTHS_AHEAD)) return { ok: false, error: "Pick times in the next six months." };
  return move(viewer, row, ["requested", "offered"], { status: "offered", times: stamps.sort().map((t) => new Date(t).toISOString()) }, "referral times offered");
}

/** The family picks one time. `seenVersion` is the routine version they were shown. */
export async function pickTime(viewer: Viewer, id: string, time: string, seenVersion: number): Promise<Result> {
  const row = await rowOf(viewer, id);
  if (!row || (await relation(viewer, row)) !== "family") return NO;
  const chosen = row.times.find((t) => Date.parse(t) === Date.parse(time));
  if (row.status !== "offered" || !chosen) return CHANGED;
  if (Date.parse(chosen) <= Date.now()) return { ok: false, error: "That time has passed. Ask for new times." };
  const share = await currentShare(viewer, row.patient_id);
  if (share.version !== seenVersion) return { ok: false, error: "The routine changed while you were looking. Reload and check what will be shared." };
  return move(viewer, row, ["offered"], { status: "booked", chosen, chosen_by_name: viewer.name, shared: share }, "referral time picked");
}

export async function markReferralSeen(viewer: Viewer, id: string): Promise<Result> {
  const row = await rowOf(viewer, id);
  if (!row || (await relation(viewer, row)) !== "receiver") return NO;
  return move(viewer, row, ["booked"], { status: "seen", seen_at: new Date().toISOString() }, "referral seen");
}

export async function sendNote(viewer: Viewer, id: string, note: string): Promise<Result> {
  const row = await rowOf(viewer, id);
  if (!row || (await relation(viewer, row)) !== "receiver") return NO;
  const text = note.trim();
  if (!text || text.length > 1000) return { ok: false, error: "Write a note, up to 1000 characters." };
  return move(viewer, row, ["seen"], { status: "noted", note: text, note_at: new Date().toISOString() }, "referral note sent");
}

export async function cancelReferral(viewer: Viewer, id: string): Promise<Result> {
  const row = await rowOf(viewer, id);
  if (!row || row.from_id !== viewer.accountId) return NO;
  return move(viewer, row, ["requested", "offered", "booked"], { status: "cancelled" }, "referral cancelled");
}

export async function markNoteSeen(viewer: Viewer, id: string): Promise<Result> {
  const row = await rowOf(viewer, id);
  if (!row || row.from_id !== viewer.accountId) return NO;
  return move(viewer, row, ["noted"], { note_seen_at: new Date().toISOString() }, "referral note read");
}

