import "server-only";
import { manilaDate } from "./age";
import { audit } from "./audit";
import { listConsultations } from "./consults";
import { db, rows } from "./db";
import { listEscalations } from "./escalations";
import { listHolds } from "./meals";
import { canSee, listPatients, visibleIds } from "./people";
import { weekEnding, type Missed } from "./progress";
import { loadProgress } from "./routines";
import { isStaff } from "./rules";
import { openVitalAlerts } from "./vitals";
import type { Result, Viewer } from "./types";

export type Report = {
  id: number; medicine: boolean; patientId: string; patient: string; date: string; wanted: string; instead: string | null; by: string; at: string;
};
export type MissedItem = Missed & { patientId: string; patient: string };

/** What the care team should look at: unavailable items not yet seen, and what was missed since yesterday. */
export async function listAlerts(viewer: Viewer): Promise<{ reports: Report[]; missed: MissedItem[] }> {
  if (!isStaff(viewer.role)) return { reports: [], missed: [] };
  const patients = await listPatients(viewer);
  if (!patients.length) return { reports: [], missed: [] };
  const ids = patients.map((p) => p.id);
  const name = new Map(patients.map((p) => [p.id, p.name]));
  const week = weekEnding(manilaDate());
  const yesterday = week.at(-2)!;

  const [found, progress] = await Promise.all([
    db().from("reports").select("id, patient_id, due_date, food_id, wanted, swap, created_by_name, created_at")
      .eq("clinic_id", viewer.clinicId).in("patient_id", ids).gte("due_date", week[0]).is("seen_at", null)
      .order("created_at", { ascending: false }),
    loadProgress(viewer.clinicId, ids),
  ]);

  return {
    reports: rows(found).map((r) => {
      const swap = r.swap as { name: string; strength?: string; amount?: string } | null;
      return {
        id: r.id, medicine: r.food_id === "", patientId: r.patient_id, patient: name.get(r.patient_id)!, date: r.due_date, wanted: r.wanted,
        instead: swap ? [swap.name, swap.strength].filter(Boolean).join(" ") + (swap.amount ? `, ${swap.amount}` : "") : null,
        by: r.created_by_name, at: r.created_at,
      };
    }),
    missed: ids.flatMap((id) =>
      progress.get(id)!.missed.filter((m) => m.date >= yesterday).map((m) => ({ ...m, patientId: id, patient: name.get(id)! }))),
  };
}

/** How many unavailable reports are waiting, for the menu. */
export async function countAlerts(viewer: Viewer): Promise<number> {
  if (!isStaff(viewer.role)) return 0;
  const ids = await visibleIds(viewer);
  if (!ids.length) return 0;
  const { count, error } = await db().from("reports").select("id", { count: "exact", head: true })
    .eq("clinic_id", viewer.clinicId).in("patient_id", ids).gte("due_date", weekEnding(manilaDate())[0]).is("seen_at", null);
  if (error) throw new Error(error.message);
  const [holds, breaches, passed, requests] = await Promise.all([
    listHolds(viewer), openVitalAlerts(viewer), listEscalations(viewer),
    viewer.role === "dietitian" ? listConsultations(viewer) : Promise.resolve([]),
  ]);
  return (count ?? 0) + holds.length + breaches.length + passed.length + requests.filter((c) => c.status === "requested").length;
}

export async function markSeen(viewer: Viewer, reportId: number): Promise<Result> {
  const no = { ok: false as const, error: "You don't have access to do that." };
  if (!isStaff(viewer.role) || !Number.isInteger(reportId)) return no;
  const [report] = rows(await db().from("reports").select("patient_id, wanted").eq("clinic_id", viewer.clinicId).eq("id", reportId));
  if (!report || !(await canSee(viewer, report.patient_id))) return no;
  rows(await db().from("reports").update({ seen_at: new Date().toISOString(), seen_by_name: viewer.name }).eq("id", reportId));
  await audit(viewer, "report seen", report.patient_id, report.wanted);
  return { ok: true };
}
