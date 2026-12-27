import "server-only";
import { cache } from "react";
import { isAdult } from "./age";
import { db, rows } from "./db";
import { adultSince, MAX_MESSAGE, threadsFor, type ChatPatient, type Thread } from "./messaging";
import { listPatients } from "./people";
import type { Result, Role, Viewer } from "./types";

export type Message = { id: number; sender: string; role: Role; body: string; at: string; mine: boolean };
export type ThreadRow = Thread & { unread: number; last: { sender: string; body: string; at: string } | null };

/** How many of the most recent messages are looked at. */
const RECENT = 500;

/** The conversations this person may open, and the date before which they may not read the group. */
const load = cache(async (viewer: Viewer): Promise<{ threads: Thread[]; from: string | null }> => {
  const patients = await listPatients(viewer);
  if (!patients.length) return { threads: [], from: null };
  const ids = patients.map((p) => p.id);
  const [team, carers] = await Promise.all([
    db().from("care_team").select("patient_id, staff_id").eq("clinic_id", viewer.clinicId).in("patient_id", ids),
    db().from("caregivers").select("patient_id, caregiver_id, relation").eq("clinic_id", viewer.clinicId).in("patient_id", ids),
  ]);
  const links = [...rows(team).map((r) => r.staff_id), ...rows(carers).map((r) => r.caregiver_id)];
  const people = links.length
    ? rows(await db().from("accounts").select("id, name, role").eq("clinic_id", viewer.clinicId).in("id", links).order("name"))
    : [];

  const list: ChatPatient[] = patients.map((p) => ({
    id: p.id,
    name: p.name,
    adult: isAdult(p.birthDate),
    doctors: people.filter((a) => (a.role === "doctor" || a.role === "dietitian") && rows(team).some((t) => t.patient_id === p.id && t.staff_id === a.id)),
    caregivers: rows(carers)
      .filter((c) => c.patient_id === p.id)
      .map((c) => ({ id: c.caregiver_id, name: people.find((a) => a.id === c.caregiver_id)?.name ?? "Caregiver", relation: c.relation })),
  }));
  // Someone who has just turned 18 sees the group chat from then on, not what was said before.
  const from = viewer.role === "patient" ? adultSince(patients[0].birthDate) : null;
  return { threads: threadsFor(viewer, list), from };
});

const readable = (from: string | null, thread: string, at: string) => !from || !thread.startsWith("g_") || at >= from;

export async function listThreads(viewer: Viewer): Promise<ThreadRow[]> {
  const { threads, from } = await load(viewer);
  if (!threads.length) return [];
  const keys = threads.map((t) => t.key);
  const [found, reads] = await Promise.all([
    db().from("messages").select("thread, sender_id, sender_name, body, created_at")
      .eq("clinic_id", viewer.clinicId).in("thread", keys).order("created_at", { ascending: false }).limit(RECENT),
    db().from("message_reads").select("thread, read_at").eq("account_id", viewer.accountId).in("thread", keys),
  ]);
  const messages = rows(found).filter((m) => readable(from, m.thread, new Date(m.created_at).toISOString()));
  const readAt = new Map(rows(reads).map((r) => [r.thread as string, new Date(r.read_at).getTime()]));

  return threads
    .map((thread) => {
      const mine = messages.filter((m) => m.thread === thread.key);
      const seen = readAt.get(thread.key) ?? 0;
      return {
        ...thread,
        unread: mine.filter((m) => m.sender_id !== viewer.accountId && new Date(m.created_at).getTime() > seen).length,
        last: mine[0] ? { sender: mine[0].sender_name, body: mine[0].body, at: mine[0].created_at } : null,
      };
    })
    .sort((a, b) => (b.last?.at ?? "").localeCompare(a.last?.at ?? ""));
}

export async function countUnread(viewer: Viewer): Promise<number> {
  return (await listThreads(viewer)).reduce((total, t) => total + t.unread, 0);
}

export async function getThread(viewer: Viewer, key: string): Promise<{ thread: Thread; messages: Message[] } | null> {
  const { threads, from } = await load(viewer);
  const thread = threads.find((t) => t.key === key);
  if (!thread) return null;
  const found = rows(await db().from("messages").select("id, sender_id, sender_name, sender_role, body, created_at")
    .eq("clinic_id", viewer.clinicId).eq("thread", key).order("created_at", { ascending: false }).limit(RECENT));
  return {
    thread,
    messages: found
      .filter((m) => readable(from, key, new Date(m.created_at).toISOString()))
      .reverse()
      .map((m) => ({
        id: m.id, sender: m.sender_name, role: m.sender_role as Role, body: m.body, at: m.created_at,
        mine: m.sender_id === viewer.accountId,
      })),
  };
}

export async function sendMessage(viewer: Viewer, key: string, body: string): Promise<Result> {
  const { threads } = await load(viewer);
  const thread = threads.find((t) => t.key === key);
  if (!thread) return { ok: false, error: "You can't send messages here." };
  const text = body.trim();
  if (!text) return { ok: false, error: "Write a message first." };
  if (text.length > MAX_MESSAGE) return { ok: false, error: `Keep it under ${MAX_MESSAGE} characters.` };
  rows(await db().from("messages").insert({
    clinic_id: viewer.clinicId, patient_id: thread.patientId, thread: key,
    sender_id: viewer.accountId, sender_name: viewer.name, sender_role: viewer.role, body: text,
  }));
  await markRead(viewer, key);
  return { ok: true };
}

export async function markRead(viewer: Viewer, key: string) {
  const { threads } = await load(viewer);
  if (!threads.some((t) => t.key === key)) return;
  // "Read up to the newest message here", in the database's own time. This server's clock may differ.
  const [latest] = rows(await db().from("messages").select("created_at")
    .eq("clinic_id", viewer.clinicId).eq("thread", key).order("created_at", { ascending: false }).limit(1));
  if (!latest) return;
  rows(await db().from("message_reads").upsert(
    { account_id: viewer.accountId, thread: key, read_at: latest.created_at },
    { onConflict: "account_id,thread" },
  ));
}
