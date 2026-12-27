// Small shared checks for the clinical records.
import "server-only";
import { db, rows } from "./db";
import { canSee, visibleIds } from "./people";
import { isStaff } from "./rules";
import type { Viewer } from "./types";

export const NO = { ok: false as const, error: "You don't have access to do that." };

/** Any doctor, nurse or dietitian who looks after this patient. */
export const isClinical = async (viewer: Viewer, patientId: string) => isStaff(viewer.role) && canSee(viewer, patientId);

/** Those who record things at the bedside. */
export const isBedside = async (viewer: Viewer, patientId: string) =>
  (viewer.role === "nurse" || viewer.role === "doctor") && canSee(viewer, patientId);

export async function namesOf(clinicId: string, ids: string[]): Promise<(id: string) => string> {
  const found = ids.length ? rows(await db().from("accounts").select("id, name").eq("clinic_id", clinicId).in("id", [...new Set(ids)])) : [];
  return (id) => found.find((a) => a.id === id)?.name ?? "Patient";
}

export type WardPatient = { id: string; name: string; room: string; since: number };

/** The patients in this nurse's ward, with when they arrived. */
export async function wardPatients(viewer: Viewer): Promise<WardPatient[]> {
  if (viewer.role !== "nurse" || !viewer.wardId) return [];
  const stays = rows(await db().from("admissions").select("patient_id, room, first_arrived_at")
    .eq("clinic_id", viewer.clinicId).eq("ward_id", viewer.wardId).in("status", ["arrived", "transferring"]));
  const name = await namesOf(viewer.clinicId, stays.map((s) => s.patient_id));
  return stays.map((s) => ({ id: s.patient_id, name: name(s.patient_id), room: s.room ?? "", since: Date.parse(s.first_arrived_at) }));
}

export { visibleIds };
