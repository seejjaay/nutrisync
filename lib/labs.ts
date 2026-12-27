// Lab results. Kept exactly as the care team typed them; the app never says what they mean.
import "server-only";
import { manilaDate } from "./age";
import { audit } from "./audit";
import { isBedside, isClinical, NO } from "./care-access";
import { db, rows } from "./db";
import type { Result, Viewer } from "./types";

export type LabRow = {
  id: number; test: string; result: string; unit: string; note: string; takenOn: string; by: string;
  /** Why it was struck out, or null if it stands. */
  struck: string | null; struckBy: string | null;
};

const line = (value: unknown, max: number) => (typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, max) : "");

export async function recordLab(viewer: Viewer, patientId: string, input: Record<string, unknown>): Promise<Result> {
  if (!(await isBedside(viewer, patientId))) return NO;
  const test = line(input.test, 80);
  const result = line(input.result, 60);
  const takenOn = line(input.takenOn, 10);
  if (!test) return { ok: false, error: "Enter the name of the test." };
  if (!result) return { ok: false, error: "Enter the result." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(takenOn) || Number.isNaN(Date.parse(takenOn))) return { ok: false, error: "Enter the date the sample was taken." };
  if (takenOn > manilaDate()) return { ok: false, error: "That date is in the future." };
  rows(await db().from("lab_results").insert({
    clinic_id: viewer.clinicId, patient_id: patientId, test, result, unit: line(input.unit, 20), note: line(input.note, 200),
    taken_on: takenOn, recorded_by_name: viewer.name,
  }));
  await audit(viewer, "lab result recorded", patientId, test);
  return { ok: true };
}

export async function getLabs(viewer: Viewer, patientId: string): Promise<LabRow[] | null> {
  if (!(await isClinical(viewer, patientId))) return null;
  const found = rows(await db().from("lab_results")
    .select("id, test, result, unit, note, taken_on, recorded_by_name, struck_reason, struck_by_name")
    .eq("clinic_id", viewer.clinicId).eq("patient_id", patientId)
    .order("taken_on", { ascending: false }).order("id", { ascending: false }).limit(100));
  return found.map((r) => ({
    id: r.id, test: r.test, result: r.result, unit: r.unit, note: r.note, takenOn: r.taken_on, by: r.recorded_by_name,
    struck: r.struck_reason, struckBy: r.struck_by_name,
  }));
}

/** A mistake stays on record, crossed out, with the reason. */
export async function strikeLab(viewer: Viewer, id: number, reason: string): Promise<Result> {
  if (!Number.isInteger(id)) return NO;
  const [row] = rows(await db().from("lab_results").select("patient_id").eq("clinic_id", viewer.clinicId).eq("id", id).is("struck_at", null));
  if (!row || !(await isBedside(viewer, row.patient_id))) return NO;
  const why = line(reason, 200);
  if (!why) return { ok: false, error: "Say why it is wrong." };
  rows(await db().from("lab_results").update({ struck_at: new Date().toISOString(), struck_by_name: viewer.name, struck_reason: why }).eq("id", id));
  await audit(viewer, "lab result struck out", row.patient_id);
  return { ok: true };
}
