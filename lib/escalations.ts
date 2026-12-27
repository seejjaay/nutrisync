// A nurse passes a question from the care group to the doctor or dietitian who should answer it.
import "server-only";
import { audit } from "./audit";
import { namesOf, NO } from "./care-access";
import { db, rows } from "./db";
import { canSee } from "./people";
import { isStaff } from "./rules";
import type { Result, Role, Viewer } from "./types";

export type Target = { id: string; name: string; role: Role };
export type Escalation = { id: number; patientId: string; patient: string; body: string; from: string; by: string; at: string };

/** Doctors on the patient's care team, and the hospital's dietitians. */
export async function escalationTargets(viewer: Viewer, patientId: string): Promise<Target[]> {
  if (!isStaff(viewer.role) || !(await canSee(viewer, patientId))) return [];
  const [team, people] = await Promise.all([
    db().from("care_team").select("staff_id").eq("clinic_id", viewer.clinicId).eq("patient_id", patientId),
    db().from("accounts").select("id, name, role").eq("clinic_id", viewer.clinicId).in("role", ["doctor", "dietitian"]).order("name"),
  ]);
  const on = new Set(rows(team).map((t) => t.staff_id));
  return rows(people).filter((p) => p.id !== viewer.accountId && (p.role === "dietitian" || on.has(p.id))) as Target[];
}

export async function passOn(viewer: Viewer, messageId: number, toId: string): Promise<Result> {
  if (!isStaff(viewer.role) || !Number.isInteger(messageId)) return NO;
  const [message] = rows(await db().from("messages").select("patient_id, thread").eq("clinic_id", viewer.clinicId).eq("id", messageId));
  if (!message || message.thread !== `g_${message.patient_id}`) return NO;
  const to = (await escalationTargets(viewer, message.patient_id)).find((t) => t.id === toId);
  if (!to) return NO;
  rows(await db().from("care_team").upsert({ patient_id: message.patient_id, staff_id: to.id, clinic_id: viewer.clinicId }));
  const { error } = await db().from("escalations").insert({
    clinic_id: viewer.clinicId, patient_id: message.patient_id, message_id: messageId, to_id: to.id, to_name: to.name, by_name: viewer.name,
  });
  if (error && error.code !== "23505") throw new Error(error.message);
  await audit(viewer, "question passed on", message.patient_id, to.name);
  return { ok: true };
}

export async function listEscalations(viewer: Viewer): Promise<Escalation[]> {
  if (!isStaff(viewer.role)) return [];
  const found = rows(await db().from("escalations").select("id, patient_id, message_id, by_name, created_at")
    .eq("clinic_id", viewer.clinicId).eq("to_id", viewer.accountId).is("answered_at", null).order("created_at", { ascending: false }));
  if (!found.length) return [];
  const [messages, name] = await Promise.all([
    db().from("messages").select("id, body, sender_name").eq("clinic_id", viewer.clinicId).in("id", found.map((e) => e.message_id)),
    namesOf(viewer.clinicId, found.map((e) => e.patient_id)),
  ]);
  return found.map((e) => {
    const m = rows(messages).find((x) => x.id === e.message_id);
    return { id: e.id, patientId: e.patient_id, patient: name(e.patient_id), body: m?.body ?? "", from: m?.sender_name ?? "", by: e.by_name, at: e.created_at };
  });
}

export async function markAnswered(viewer: Viewer, id: number): Promise<Result> {
  if (!Number.isInteger(id)) return NO;
  const done = rows(await db().from("escalations").update({ answered_at: new Date().toISOString() })
    .eq("clinic_id", viewer.clinicId).eq("id", id).eq("to_id", viewer.accountId).is("answered_at", null).select("id"));
  return done.length ? { ok: true } : NO;
}
