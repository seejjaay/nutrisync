import "server-only";
import { manilaDate, manilaTime } from "./age";
import { audit } from "./audit";
import { db, rows } from "./db";
import { canSee, foodAllergiesOf } from "./people";
import {
  asNeededOn, cleanRoutine, dueOn, emptyRoutine, itemDetail, itemTitle, type Routine,
} from "./routine";
import { isStaff } from "./rules";
import type { Result, Viewer } from "./types";

export type Published = { routine: Routine; version: number; publishedBy: string; publishedAt: string };

export type Editor = {
  routine: Routine;
  /** Send this back when saving, so nobody's change is overwritten. */
  revision: number;
  updatedBy: string;
  updatedAt: string | null;
  published: Omit<Published, "routine"> | null;
  /** The draft differs from what the patient sees. */
  unpublished: boolean;
};

export type Entry = {
  itemId: string;
  time: string;
  kind: "meal" | "medicine";
  title: string;
  detail: string;
  note: string;
  done: boolean;
  markedBy: string;
};

export type Day = {
  date: string;
  /** Time in Manila, "HH:MM", when this was worked out. */
  now: string;
  published: boolean;
  entries: Entry[];
  asNeeded: { itemId: string; title: string; detail: string; note: string; taken: string[] }[];
};

const latest = async (viewer: Viewer, patientId: string): Promise<Published | null> => {
  const [row] = rows(await db().from("routine_versions").select("content, version, published_by_name, published_at")
    .eq("clinic_id", viewer.clinicId).eq("patient_id", patientId).order("version", { ascending: false }).limit(1));
  return row
    ? { routine: row.content as Routine, version: row.version, publishedBy: row.published_by_name, publishedAt: row.published_at }
    : null;
};

/** What the patient and caregivers see. Drafts are never part of it. */
export async function getPublished(viewer: Viewer, patientId: string): Promise<Published | null> {
  return (await canSee(viewer, patientId)) ? latest(viewer, patientId) : null;
}

const mayEdit = async (viewer: Viewer, patientId: string) => isStaff(viewer.role) && canSee(viewer, patientId);

const draftRow = async (viewer: Viewer, patientId: string) =>
  rows(await db().from("routine_drafts").select("content, revision, updated_by_name, updated_at")
    .eq("clinic_id", viewer.clinicId).eq("patient_id", patientId).limit(1))[0];

export async function getEditor(viewer: Viewer, patientId: string): Promise<Editor | null> {
  if (!(await mayEdit(viewer, patientId))) return null;
  const [draft, published] = await Promise.all([draftRow(viewer, patientId), latest(viewer, patientId)]);
  const routine = (draft?.content as Routine | undefined) ?? published?.routine ?? emptyRoutine();
  return {
    routine,
    revision: draft?.revision ?? 0,
    updatedBy: draft?.updated_by_name ?? "",
    updatedAt: draft?.updated_at ?? null,
    published: published && { version: published.version, publishedBy: published.publishedBy, publishedAt: published.publishedAt },
    unpublished: !!draft && JSON.stringify(cleaned(draft.content)) !== JSON.stringify(cleaned(published?.routine)),
  };
}

// The database may reorder keys inside saved JSON, so compare through the same rebuild.
const cleaned = (content: unknown) => {
  const result = cleanRoutine(content, []);
  return result.ok ? result.routine : content;
};

export async function saveRoutine(
  viewer: Viewer, patientId: string, revision: number, input: unknown, publish: boolean,
): Promise<Result<{ revision: number; version: number | null }>> {
  if (!(await mayEdit(viewer, patientId))) return { ok: false, error: "You don't have access to change this routine." };
  const checked = cleanRoutine(input, await foodAllergiesOf(viewer, patientId));
  if (!checked.ok) return checked;
  if (publish && !checked.routine.items.length) return { ok: false, error: "Add at least one meal or medicine before publishing." };
  if (!Number.isInteger(revision) || revision < 0) return { ok: false, error: "Reload the page and try again." };

  const saved = rows(await db().rpc("save_routine", {
    p_patient: patientId, p_clinic: viewer.clinicId, p_revision: revision, p_content: checked.routine,
    p_by: viewer.accountId, p_by_name: viewer.name, p_publish: publish,
  })) as unknown as { revision?: number; version: number | null };
  if (typeof saved?.revision !== "number") {
    const other = (await draftRow(viewer, patientId))?.updated_by_name || "Someone else";
    return { ok: false, error: `${other} changed this routine while you had it open. Reload to see their changes, then make yours again.` };
  }
  await audit(viewer, publish ? "routine published" : "routine draft saved", patientId, publish ? `version ${saved.version}` : "");
  return { ok: true, revision: saved.revision, version: saved.version };
}

type LogRow = { item_id: string; due_time: string; marked_by_name: string; snapshot: Omit<Entry, "done" | "markedBy" | "itemId" | "time"> };

export async function getDay(viewer: Viewer, patientId: string, at = new Date()): Promise<Day | null> {
  if (!(await canSee(viewer, patientId))) return null;
  const date = manilaDate(at);
  const [published, logged] = await Promise.all([
    latest(viewer, patientId),
    db().from("logs").select("item_id, due_time, marked_by_name, snapshot")
      .eq("clinic_id", viewer.clinicId).eq("patient_id", patientId).eq("due_date", date).order("due_time"),
  ]);
  const logs = rows(logged) as unknown as LogRow[];
  const routine = published?.routine ?? emptyRoutine();
  const find = (itemId: string, time: string) => logs.find((l) => l.item_id === itemId && l.due_time === time);
  const snapshot = (item: Routine["items"][number]) => ({ kind: item.kind, title: itemTitle(item), detail: itemDetail(item), note: item.note });

  const entries: Entry[] = dueOn(routine, date).map(({ item, time }) => {
    const log = find(item.id, time);
    return { itemId: item.id, time, ...(log?.snapshot ?? snapshot(item)), done: !!log, markedBy: log?.marked_by_name ?? "" };
  });
  const asNeeded = asNeededOn(routine, date).map((item) => ({
    itemId: item.id, title: itemTitle(item), detail: itemDetail(item), note: item.note,
    taken: logs.filter((l) => l.item_id === item.id).map((l) => l.due_time),
  }));
  // Things done earlier today stay, even if a newer routine no longer lists them.
  for (const log of logs) {
    if (entries.some((e) => e.itemId === log.item_id && e.time === log.due_time)) continue;
    if (asNeeded.some((a) => a.itemId === log.item_id)) continue;
    entries.push({ itemId: log.item_id, time: log.due_time, ...log.snapshot, done: true, markedBy: log.marked_by_name });
  }
  entries.sort((a, b) => a.time.localeCompare(b.time) || a.title.localeCompare(b.title));
  return { date, now: manilaTime(at), published: !!published, entries, asNeeded };
}

const NOT_DUE = { ok: false as const, error: "That isn't on today's routine any more. Reload the page." };

/** Records that an item was eaten or taken today. `time` "now" is for when-needed medicines. */
export async function mark(viewer: Viewer, patientId: string, itemId: string, time: string): Promise<Result> {
  const day = await getDay(viewer, patientId);
  if (!day) return { ok: false, error: "You don't have access to do that." };
  const extra = time === "now" ? day.asNeeded.find((a) => a.itemId === itemId) : undefined;
  const entry = extra ?? day.entries.find((e) => e.itemId === itemId && e.time === time);
  if (!entry) return NOT_DUE;
  const { title, detail, note } = entry;
  const kind = "kind" in entry ? entry.kind : "medicine";
  const { error } = await db().from("logs").insert({
    patient_id: patientId, clinic_id: viewer.clinicId, item_id: itemId, due_date: day.date,
    due_time: extra ? day.now : time, status: "done", snapshot: { kind, title, detail, note },
    marked_by: viewer.accountId, marked_by_name: viewer.name,
  });
  // Tapping twice is not an error.
  if (error && error.code !== "23505") throw new Error(error.message);
  return { ok: true };
}

/** Takes back a mark made today. Earlier days can't be changed. */
export async function unmark(viewer: Viewer, patientId: string, itemId: string, time: string): Promise<Result> {
  if (!(await canSee(viewer, patientId))) return { ok: false, error: "You don't have access to do that." };
  rows(await db().from("logs").delete()
    .eq("clinic_id", viewer.clinicId).eq("patient_id", patientId).eq("item_id", itemId)
    .eq("due_date", manilaDate()).eq("due_time", time));
  return { ok: true };
}
