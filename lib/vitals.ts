// Vital signs. The app records and compares against limits the care team typed; it never says what to do.
import "server-only";
import { audit } from "./audit";
import { isBedside, isClinical, namesOf, NO, visibleIds, wardPatients } from "./care-access";
import { db, rows } from "./db";
import { isStaff } from "./rules";
import { VITALS, type VitalKey } from "./vital-signs";
import type { Result, Viewer } from "./types";

export type Readings = Partial<Record<VitalKey, number>>;
export type Limits = Partial<Record<VitalKey, { min?: number; max?: number }>>;
export type Breach = { key: VitalKey; label: string; value: number; limit: number; side: "above" | "below" };
export type VitalRow = { id: number; at: string; readings: Readings; breaches: Breach[]; by: string; seenBy: string | null };
export type VitalPlan = { limits: Limits; everyMinutes: number | null; setBy: string };
export type VitalChart = { rows: VitalRow[]; plan: VitalPlan | null };
export type VitalAlert = { id: number; patientId: string; patient: string; at: string; by: string; breaches: Breach[] };
export type Overdue = { patientId: string; name: string; room: string; everyMinutes: number; lastAt: string | null };

const keys = Object.keys(VITALS) as VitalKey[];
const within = (key: VitalKey, n: number) => Number.isFinite(n) && n >= VITALS[key].min && n <= VITALS[key].max;

const planRow = async (clinicId: string, patientId: string) =>
  rows(await db().from("vital_plans").select("limits, every_minutes, set_by_name").eq("clinic_id", clinicId).eq("patient_id", patientId))[0];

export async function recordVitals(viewer: Viewer, patientId: string, input: Record<string, unknown>): Promise<Result> {
  if (!(await isBedside(viewer, patientId))) return NO;
  const readings: Readings = {};
  for (const [key, raw] of Object.entries(input)) {
    if (raw === "" || raw === undefined || raw === null) continue;
    if (!keys.includes(key as VitalKey)) return { ok: false, error: "Unknown reading." };
    const n = Number(raw);
    const vital = VITALS[key as VitalKey];
    if (!within(key as VitalKey, n)) return { ok: false, error: `Check ${vital.label.toLowerCase()}: expected ${vital.min} to ${vital.max} ${vital.unit}.` };
    readings[key as VitalKey] = n;
  }
  if (!Object.keys(readings).length) return { ok: false, error: "Enter at least one reading." };
  if (readings.sys !== undefined && readings.dia !== undefined && readings.dia >= readings.sys)
    return { ok: false, error: "The lower blood pressure number must be less than the upper one." };

  const limits = ((await planRow(viewer.clinicId, patientId))?.limits ?? {}) as Limits;
  const breaches: Breach[] = keys.flatMap((key): Breach[] => {
    const value = readings[key];
    const limit = limits[key];
    if (value === undefined || !limit) return [];
    if (limit.max !== undefined && value > limit.max) return [{ key, label: VITALS[key].label, value, limit: limit.max, side: "above" as const }];
    if (limit.min !== undefined && value < limit.min) return [{ key, label: VITALS[key].label, value, limit: limit.min, side: "below" as const }];
    return [];
  });
  rows(await db().from("vitals").insert({ clinic_id: viewer.clinicId, patient_id: patientId, readings, breaches, recorded_by_name: viewer.name }));
  await audit(viewer, "vitals recorded", patientId, breaches.length ? `${breaches.length} over limit` : "");
  return { ok: true };
}

export async function setVitalPlan(viewer: Viewer, patientId: string, input: Record<string, { min?: unknown; max?: unknown }>, everyMinutes: number | null): Promise<Result> {
  if (!(await isBedside(viewer, patientId))) return NO;
  const limits: Limits = {};
  for (const [key, range] of Object.entries(input)) {
    if (!keys.includes(key as VitalKey)) return { ok: false, error: "Unknown reading." };
    const vital = VITALS[key as VitalKey];
    const clean: { min?: number; max?: number } = {};
    for (const side of ["min", "max"] as const) {
      const raw = range?.[side];
      if (raw === "" || raw === undefined || raw === null) continue;
      if (!within(key as VitalKey, Number(raw))) return { ok: false, error: `Check the ${vital.label.toLowerCase()} limit.` };
      clean[side] = Number(raw);
    }
    if (clean.min !== undefined && clean.max !== undefined && clean.min >= clean.max)
      return { ok: false, error: `The lowest ${vital.label.toLowerCase()} must be below the highest.` };
    if (clean.min !== undefined || clean.max !== undefined) limits[key as VitalKey] = clean;
  }
  if (everyMinutes !== null && !(Number.isInteger(everyMinutes) && everyMinutes >= 15 && everyMinutes <= 1440))
    return { ok: false, error: "Check how often to measure." };
  rows(await db().from("vital_plans").upsert({
    patient_id: patientId, clinic_id: viewer.clinicId, limits, every_minutes: everyMinutes, set_by_name: viewer.name, updated_at: new Date().toISOString(),
  }));
  await audit(viewer, "vital limits set", patientId);
  return { ok: true };
}

export async function getVitals(viewer: Viewer, patientId: string): Promise<VitalChart | null> {
  if (!(await isClinical(viewer, patientId))) return null;
  const [found, plan] = await Promise.all([
    db().from("vitals").select("id, at, readings, breaches, recorded_by_name, seen_by_name")
      .eq("clinic_id", viewer.clinicId).eq("patient_id", patientId).order("at", { ascending: false }).limit(48),
    planRow(viewer.clinicId, patientId),
  ]);
  return {
    rows: rows(found).map((v) => ({ id: v.id, at: v.at, readings: v.readings as Readings, breaches: v.breaches as Breach[], by: v.recorded_by_name, seenBy: v.seen_by_name })),
    plan: plan ? { limits: plan.limits as Limits, everyMinutes: plan.every_minutes, setBy: plan.set_by_name } : null,
  };
}

/** Readings over a limit that nobody has acknowledged, for the patients this person looks after. */
export async function openVitalAlerts(viewer: Viewer): Promise<VitalAlert[]> {
  if (!isStaff(viewer.role)) return [];
  const ids = await visibleIds(viewer);
  if (!ids.length) return [];
  const found = rows(await db().from("vitals").select("id, patient_id, at, breaches, recorded_by_name")
    .eq("clinic_id", viewer.clinicId).in("patient_id", ids).is("seen_at", null).neq("breaches", "[]")
    .gte("at", new Date(Date.now() - 7 * 86_400_000).toISOString()).order("at", { ascending: false }));
  const name = await namesOf(viewer.clinicId, found.map((v) => v.patient_id));
  return found.map((v) => ({ id: v.id, patientId: v.patient_id, patient: name(v.patient_id), at: v.at, by: v.recorded_by_name, breaches: v.breaches as Breach[] }));
}

export async function markVitalSeen(viewer: Viewer, id: number): Promise<Result> {
  if (!Number.isInteger(id)) return NO;
  const [reading] = rows(await db().from("vitals").select("patient_id").eq("clinic_id", viewer.clinicId).eq("id", id).is("seen_at", null));
  if (!reading || !(await isBedside(viewer, reading.patient_id))) return NO;
  rows(await db().from("vitals").update({ seen_at: new Date().toISOString(), seen_by_name: viewer.name }).eq("id", id));
  await audit(viewer, "vital alert seen", reading.patient_id);
  return { ok: true };
}

/** Ward patients whose next check is due, by the schedule the team set. */
export async function stationChecks(viewer: Viewer, at = new Date()): Promise<Overdue[]> {
  const patients = await wardPatients(viewer);
  if (!patients.length) return [];
  const ids = patients.map((p) => p.id);
  const [plans, readings] = await Promise.all([
    db().from("vital_plans").select("patient_id, every_minutes").eq("clinic_id", viewer.clinicId).in("patient_id", ids).not("every_minutes", "is", null),
    db().from("vitals").select("patient_id, at").eq("clinic_id", viewer.clinicId).in("patient_id", ids).order("at", { ascending: false }),
  ]);
  return rows(plans).flatMap((plan) => {
    const p = patients.find((x) => x.id === plan.patient_id)!;
    const last = rows(readings).find((r) => r.patient_id === p.id)?.at ?? null;
    const since = last ? Date.parse(last) : p.since;
    return at.getTime() - since >= plan.every_minutes * 60_000 ? [{ patientId: p.id, name: p.name, room: p.room, everyMinutes: plan.every_minutes, lastAt: last }] : [];
  });
}
