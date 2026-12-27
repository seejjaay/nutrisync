import "server-only";
import { audit } from "./audit";
import { db, rows } from "./db";
import { canSee } from "./people";
import { isStaff } from "./rules";
import type { Result, Viewer } from "./types";

export type Ward = { id: string; name: string };
export type AdmissionStatus = "expected" | "arrived" | "transferring";
export type Admission = {
  id: string; status: AdmissionStatus;
  /** The station responsible now; empty until the patient first arrives. */
  ward: string; room: string;
  /** Where they are headed, if they are on the move. */
  nextWard: string; nextRoom: string;
};
export type Incoming = { id: string; name: string; room: string; from: string };
export type Board = { ward: Ward; incoming: Incoming[]; patients: { id: string; name: string; room: string; leavingFor: string }[] };

type Row = {
  id: string; patient_id: string; status: AdmissionStatus | "discharged"; ward_id: string | null; room: string | null;
  next_ward_id: string | null; next_room: string | null; first_arrived_at: string | null;
};

const NO = { ok: false as const, error: "You don't have access to do that." };
const CHANGED = { ok: false as const, error: "This has changed. Reload the page." };
const FIELDS = "id, patient_id, status, ward_id, room, next_ward_id, next_room, first_arrived_at";
const clean = (value: string, max: number) => value.trim().replace(/\s+/g, " ").slice(0, max);

const wardsOf = async (clinicId: string): Promise<Ward[]> =>
  rows(await db().from("wards").select("id, name").eq("clinic_id", clinicId).order("name"));

export const listWards = async (viewer: Viewer): Promise<Ward[]> =>
  isStaff(viewer.role) || viewer.role === "kitchen" ? wardsOf(viewer.clinicId) : [];

export async function addWard(viewer: Viewer, name: string): Promise<Result<{ id: string }>> {
  if (viewer.role !== "doctor") return NO;
  const text = clean(name, 60);
  if (!text) return { ok: false, error: "Enter a ward name." };
  const { data, error } = await db().from("wards").insert({ clinic_id: viewer.clinicId, name: text }).select("id").single();
  if (error?.code === "23505") return { ok: false, error: "There is already a ward with that name." };
  if (error) throw new Error(error.message);
  await audit(viewer, "ward added", null, text);
  return { ok: true, id: data.id };
}

export async function setNurseWard(viewer: Viewer, nurseId: string, wardId: string | null): Promise<Result> {
  if (viewer.role !== "doctor") return NO;
  if (wardId && !(await wardsOf(viewer.clinicId)).some((w) => w.id === wardId)) return NO;
  const changed = rows(await db().from("accounts").update({ ward_id: wardId })
    .eq("clinic_id", viewer.clinicId).eq("id", nurseId).eq("role", "nurse").select("id"));
  if (!changed.length) return NO;
  await audit(viewer, "nurse ward set");
  return { ok: true };
}

const openRow = async (clinicId: string, patientId: string): Promise<Row | null> =>
  (rows(await db().from("admissions").select(FIELDS).eq("clinic_id", clinicId).eq("patient_id", patientId)
    .neq("status", "discharged").limit(1))[0] as Row | undefined) ?? null;

/** In a ward right now. Someone only expected is still at home. */
export async function isAdmitted(clinicId: string, patientId: string): Promise<boolean> {
  const row = await openRow(clinicId, patientId);
  return !!row && row.status !== "expected";
}

export async function getAdmission(viewer: Viewer, patientId: string): Promise<Admission | null> {
  if (!(await canSee(viewer, patientId))) return null;
  const [row, wards] = await Promise.all([openRow(viewer.clinicId, patientId), wardsOf(viewer.clinicId)]);
  if (!row) return null;
  const name = (id: string | null) => wards.find((w) => w.id === id)?.name ?? "";
  return {
    id: row.id, status: row.status as AdmissionStatus, ward: name(row.ward_id), room: row.room ?? "",
    nextWard: name(row.next_ward_id), nextRoom: row.next_room ?? "",
  };
}

const mayMove = async (viewer: Viewer, patientId: string) => isStaff(viewer.role) && canSee(viewer, patientId);

export async function admit(viewer: Viewer, patientId: string, wardId: string, room: string): Promise<Result> {
  if (!(await mayMove(viewer, patientId))) return NO;
  if (!(await wardsOf(viewer.clinicId)).some((w) => w.id === wardId)) return { ok: false, error: "Choose a ward." };
  const text = clean(room, 20);
  if (!text) return { ok: false, error: "Enter a room." };
  const { error } = await db().from("admissions").insert({
    clinic_id: viewer.clinicId, patient_id: patientId, next_ward_id: wardId, next_room: text, admitted_by_name: viewer.name,
  });
  if (error?.code === "23505") return { ok: false, error: "This patient is already admitted." };
  if (error) throw new Error(error.message);
  await audit(viewer, "admitted", patientId);
  return { ok: true };
}

/** The receiving ward's nurse says the patient is here. Only then does the ward become responsible. */
export async function confirmArrival(viewer: Viewer, admissionId: string): Promise<Result> {
  if (viewer.role !== "nurse" || !viewer.wardId) return NO;
  const [row] = rows(await db().from("admissions").select(FIELDS).eq("clinic_id", viewer.clinicId).eq("id", admissionId)
    .eq("next_ward_id", viewer.wardId).in("status", ["expected", "transferring"])) as Row[];
  if (!row) return NO;
  const moved = rows(await db().from("admissions").update({
    status: "arrived", ward_id: row.next_ward_id, room: row.next_room, next_ward_id: null, next_room: null,
    arrived_at: new Date().toISOString(), confirmed_by_name: viewer.name,
    first_arrived_at: row.first_arrived_at ?? new Date().toISOString(),
  }).eq("id", row.id).eq("status", row.status).eq("next_ward_id", viewer.wardId).eq("next_room", row.next_room!).select("id"));
  if (!moved.length) return CHANGED;
  await audit(viewer, "arrival confirmed", row.patient_id);
  return { ok: true };
}

export async function transfer(viewer: Viewer, patientId: string, wardId: string, room: string): Promise<Result> {
  if (!(await mayMove(viewer, patientId))) return NO;
  if (!(await wardsOf(viewer.clinicId)).some((w) => w.id === wardId)) return { ok: false, error: "Choose a ward." };
  const text = clean(room, 20);
  if (!text) return { ok: false, error: "Enter a room." };
  const row = await openRow(viewer.clinicId, patientId);
  if (!row || row.status !== "arrived") return { ok: false, error: "This patient has to arrive before they can be moved." };
  // Another room in the same ward: the same station, so nothing to confirm.
  const change = row.ward_id === wardId ? { room: text } : { status: "transferring", next_ward_id: wardId, next_room: text };
  const moved = rows(await db().from("admissions").update(change).eq("id", row.id).eq("status", "arrived").eq("ward_id", row.ward_id!).select("id"));
  if (!moved.length) return CHANGED;
  await audit(viewer, row.ward_id === wardId ? "room changed" : "transfer started", patientId, text);
  return { ok: true };
}

export async function cancelTransfer(viewer: Viewer, patientId: string): Promise<Result> {
  if (!(await mayMove(viewer, patientId))) return NO;
  const moved = rows(await db().from("admissions").update({ status: "arrived", next_ward_id: null, next_room: null })
    .eq("clinic_id", viewer.clinicId).eq("patient_id", patientId).eq("status", "transferring").select("id"));
  if (!moved.length) return CHANGED;
  await audit(viewer, "transfer cancelled", patientId);
  return { ok: true };
}

/** Ends the stay, or calls off an admission that never happened. */
export async function discharge(viewer: Viewer, patientId: string): Promise<Result> {
  if (!(await mayMove(viewer, patientId))) return NO;
  const moved = rows(await db().from("admissions").update({ status: "discharged", discharged_at: new Date().toISOString() })
    .eq("clinic_id", viewer.clinicId).eq("patient_id", patientId).neq("status", "discharged").select("id"));
  if (!moved.length) return CHANGED;
  await audit(viewer, "discharged", patientId);
  return { ok: true };
}

/** What a nurse's own station shows. Nobody else has a station. */
export async function wardBoard(viewer: Viewer): Promise<Board | null> {
  if (viewer.role !== "nurse" || !viewer.wardId) return null;
  const [wards, found] = await Promise.all([
    wardsOf(viewer.clinicId),
    db().from("admissions").select(FIELDS).eq("clinic_id", viewer.clinicId).neq("status", "discharged")
      .or(`ward_id.eq.${viewer.wardId},next_ward_id.eq.${viewer.wardId}`),
  ]);
  const ward = wards.find((w) => w.id === viewer.wardId);
  if (!ward) return null;
  const list = rows(found) as Row[];
  const names = list.length
    ? rows(await db().from("accounts").select("id, name").eq("clinic_id", viewer.clinicId).in("id", list.map((r) => r.patient_id)))
    : [];
  const name = (id: string) => (names.find((n) => n.id === id)?.name as string) ?? "Patient";
  const wardName = (id: string | null) => wards.find((w) => w.id === id)?.name ?? "";
  return {
    ward,
    incoming: list.filter((r) => r.next_ward_id === ward.id)
      .map((r) => ({ id: r.id, name: name(r.patient_id), room: r.next_room ?? "", from: wardName(r.ward_id) })),
    patients: list.filter((r) => r.ward_id === ward.id)
      .map((r) => ({ id: r.patient_id, name: name(r.patient_id), room: r.room ?? "", leavingFor: wardName(r.next_ward_id) }))
      .sort((a, b) => a.room.localeCompare(b.room, undefined, { numeric: true })),
  };
}
