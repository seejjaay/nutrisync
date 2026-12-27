// Online consultation with a dietitian: ask, get a written answer or a time with a meeting link.
import "server-only";
import { audit } from "./audit";
import { namesOf, NO, visibleIds } from "./care-access";
import { db, rows } from "./db";
import { canSee } from "./people";
import type { Result, Viewer } from "./types";

export type ConsultStatus = "requested" | "answered" | "offered" | "booked" | "closed";
export type Consultation = {
  id: string; patientId: string; patient: string; by: string; topic: string; question: string; status: ConsultStatus;
  dietitian: string; reply: string; times: string[]; chosen: string | null; meetingUrl: string; at: string;
};
export const TOPICS = ["Food choices", "Allergy", "Tube or IV feeding", "Weight and appetite", "Medicine with food", "Other"];

const CHANGED = { ok: false as const, error: "This request has changed. Reload the page." };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Families ask on the patient's behalf or their own; a patient under 18 leaves it to a caregiver. */
const isFamily = async (viewer: Viewer, patientId: string) =>
  (viewer.role === "caregiver" || (viewer.role === "patient" && !viewer.child)) && canSee(viewer, patientId);

export async function requestConsultation(viewer: Viewer, patientId: string, topic: string, question: string): Promise<Result<{ id: string }>> {
  if (!(await isFamily(viewer, patientId))) return NO;
  const text = question.trim();
  if (!topic.trim() || !text || text.length > 800) return { ok: false, error: "Write your question, up to 800 characters." };
  const { data, error } = await db().from("consultations").insert({
    clinic_id: viewer.clinicId, patient_id: patientId, requested_by: viewer.accountId, requested_by_name: viewer.name,
    topic: topic.trim().slice(0, 80), question: text,
  }).select("id").single();
  if (error) throw new Error(error.message);
  await audit(viewer, "consultation requested", patientId);
  return { ok: true, id: data.id };
}

export async function listConsultations(viewer: Viewer): Promise<Consultation[]> {
  if (viewer.role === "kitchen" || viewer.child) return [];
  let query = db().from("consultations").select("*").eq("clinic_id", viewer.clinicId).order("created_at", { ascending: false });
  // Dietitians work through everyone's requests; others see only their own patients'.
  if (viewer.role !== "dietitian") {
    const ids = await visibleIds(viewer);
    if (!ids.length) return [];
    query = query.in("patient_id", ids);
  }
  const found = rows(await query);
  const name = await namesOf(viewer.clinicId, found.map((c) => c.patient_id));
  return found.map((c) => ({
    id: c.id, patientId: c.patient_id, patient: name(c.patient_id), by: c.requested_by_name, topic: c.topic, question: c.question,
    status: c.status as ConsultStatus, dietitian: c.dietitian_name ?? "", reply: c.reply ?? "", times: c.times, chosen: c.chosen,
    // The link is for the family and the dietitian, once there is something to join.
    meetingUrl: c.meeting_url ?? "", at: c.created_at,
  }));
}

const rowOf = async (viewer: Viewer, id: string) =>
  UUID.test(id) ? rows(await db().from("consultations").select("*").eq("clinic_id", viewer.clinicId).eq("id", id))[0] : undefined;

/** Taking on a request puts the dietitian on the patient's care team, so they can chat and see the plan. */
const join = async (viewer: Viewer, patientId: string) =>
  rows(await db().from("care_team").upsert({ patient_id: patientId, staff_id: viewer.accountId, clinic_id: viewer.clinicId }));

async function move(viewer: Viewer, id: string, from: ConsultStatus[], change: Record<string, unknown>): Promise<Result> {
  const moved = rows(await db().from("consultations").update(change).eq("clinic_id", viewer.clinicId).eq("id", id).in("status", from).select("id"));
  return moved.length ? { ok: true } : CHANGED;
}

export async function replyConsultation(viewer: Viewer, id: string, reply: string): Promise<Result> {
  if (viewer.role !== "dietitian") return NO;
  const row = await rowOf(viewer, id);
  if (!row || row.status === "closed") return CHANGED;
  const text = reply.trim();
  if (!text || text.length > 1000) return { ok: false, error: "Write a reply, up to 1000 characters." };
  await join(viewer, row.patient_id);
  const status = row.status === "requested" ? "answered" : row.status;
  return move(viewer, id, [row.status], { reply: text, status, dietitian_id: viewer.accountId, dietitian_name: viewer.name });
}

export async function offerConsultTimes(viewer: Viewer, id: string, times: string[], meetingUrl: string): Promise<Result> {
  if (viewer.role !== "dietitian") return NO;
  const row = await rowOf(viewer, id);
  if (!row) return CHANGED;
  const stamps = [...new Set(times.filter(Boolean).map((t) => Date.parse(t)))];
  if (!stamps.length || stamps.length > 3 || !stamps.every((t) => t > Date.now())) return { ok: false, error: "Offer one to three times in the future." };
  let url = "";
  try {
    const parsed = new URL(meetingUrl.trim());
    if (parsed.protocol === "https:" && parsed.href.length <= 300) url = parsed.href;
  } catch {}
  if (!url) return { ok: false, error: "Paste a meeting link that starts with https://" };
  await join(viewer, row.patient_id);
  return move(viewer, id, ["requested", "answered", "offered"], {
    status: "offered", times: stamps.sort().map((t) => new Date(t).toISOString()), meeting_url: url, dietitian_id: viewer.accountId, dietitian_name: viewer.name,
  });
}

export async function pickConsultTime(viewer: Viewer, id: string, time: string): Promise<Result> {
  const row = await rowOf(viewer, id);
  if (!row || !(await isFamily(viewer, row.patient_id))) return NO;
  const chosen = (row.times as string[]).find((t) => Date.parse(t) === Date.parse(time));
  if (!chosen || Date.parse(chosen) <= Date.now()) return CHANGED;
  return move(viewer, id, ["offered"], { status: "booked", chosen });
}

export async function closeConsultation(viewer: Viewer, id: string): Promise<Result> {
  if (viewer.role !== "dietitian") return NO;
  if (!(await rowOf(viewer, id))) return CHANGED;
  return move(viewer, id, ["requested", "answered", "offered", "booked"], { status: "closed" });
}
