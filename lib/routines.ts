import "server-only";
import { manilaDate, manilaTime } from "./age";
import { isAdmitted } from "./admissions";
import { audit } from "./audit";
import { db, rows } from "./db";
import { canSee, foodAllergiesOf, visibleIds } from "./people";
import { progressFor, snapshotOf, weekEnding, type Logged, type Progress, type Snapshot, type Version } from "./progress";
import type { Food } from "./foods";
import { allFoods } from "./own-foods";
import { swapsFor } from "./swaps";
import { onList, slotTime } from "./tickets";
import {
  allergyHits, asNeededOn, beforePlan, cleanRoutine, dietOf, dueOn, emptyRoutine, foodById, foodOf, type FoodEntry, type Item, type MedicineItem, type Routine,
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

export type Alternative = NonNullable<MedicineItem["alternative"]>;

export type MealFood = {
  foodId: string;
  name: string;
  swap: { foodId: string; name: string } | null;
  reported: boolean;
  /** What may be eaten instead if this one isn't available. */
  options: { foodId: string; name: string; portion: string }[];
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
  /** Someone said part of this couldn't be had. */
  reported: boolean;
  foods: MealFood[];
  alternative: Alternative | null;
  /** The approved alternative is being used today. */
  usingAlternative: boolean;
  /** From before the first plan reached them: shown nowhere as late or missed. */
  early: boolean;
};

export type Day = {
  date: string;
  /** Time in Manila, "HH:MM", when this was worked out. */
  now: string;
  published: boolean;
  entries: Entry[];
  asNeeded: { itemId: string; title: string; detail: string; note: string; taken: string[]; reported: boolean; alternative: Alternative | null; usingAlternative: boolean }[];
};

/** Reports about when-needed medicines have no time of their own. */
const NEEDED = "needed";

type ReportRow = { item_id: string; due_time: string; food_id: string; swap: { foodId?: string; name: string; strength?: string; amount?: string } | null };
type LogRow = { item_id: string; due_time: string; marked_by_name: string; snapshot: Snapshot };

/** The item as it stands today, with any swaps the patient chose. */
function withSwaps(item: Item, reports: ReportRow[]): Item {
  if (item.kind === "meal") {
    return {
      ...item,
      foods: item.foods.map((entry) => {
        const swap = reports.find((r) => r.food_id === entry.foodId)?.swap?.foodId;
        return swap && foodById(swap) ? { ...entry, foodId: swap } : entry;
      }),
    };
  }
  const swap = reports.find((r) => r.food_id === "")?.swap;
  return swap ? { ...item, name: swap.name, strength: swap.strength ?? "", amount: swap.amount ?? item.amount } : item;
}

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
  const ownFoods = draft ? await allFoods(viewer.clinicId) : [];
  return {
    routine,
    revision: draft?.revision ?? 0,
    updatedBy: draft?.updated_by_name ?? "",
    updatedAt: draft?.updated_at ?? null,
    published: published && { version: published.version, publishedBy: published.publishedBy, publishedAt: published.publishedAt },
    unpublished: !!draft && JSON.stringify(cleaned(draft.content, ownFoods)) !== JSON.stringify(cleaned(published?.routine, ownFoods)),
  };
}

// The database may reorder keys inside saved JSON, so compare through the same rebuild.
const cleaned = (content: unknown, ownFoods: Food[]) => {
  const result = cleanRoutine(content, [], ownFoods);
  return result.ok ? result.routine : content;
};

export async function saveRoutine(
  viewer: Viewer, patientId: string, revision: number, input: unknown, publish: boolean,
): Promise<Result<{ revision: number; version: number | null }>> {
  if (!(await mayEdit(viewer, patientId))) return { ok: false, error: "You don't have access to change this routine." };
  const checked = cleanRoutine(input, await foodAllergiesOf(viewer, patientId), await allFoods(viewer.clinicId));
  if (!checked.ok) return checked;
  // Someone fed only by mouth needs something to eat or take; a tube or IV plan can stand on its own.
  if (publish && !checked.routine.items.length && dietOf(checked.routine).feeding.join() === "oral") return { ok: false, error: "Add at least one meal or medicine before publishing." };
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

export async function getDay(viewer: Viewer, patientId: string, at = new Date()): Promise<Day | null> {
  if (!(await canSee(viewer, patientId))) return null;
  const date = manilaDate(at);
  const [published, logged, reported, allergies] = await Promise.all([
    latest(viewer, patientId),
    db().from("logs").select("item_id, due_time, marked_by_name, snapshot")
      .eq("clinic_id", viewer.clinicId).eq("patient_id", patientId).eq("due_date", date).order("due_time"),
    db().from("reports").select("item_id, due_time, food_id, swap")
      .eq("clinic_id", viewer.clinicId).eq("patient_id", patientId).eq("due_date", date),
    foodAllergiesOf(viewer, patientId),
  ]);
  const logs = rows(logged) as unknown as LogRow[];
  const reports = rows(reported) as unknown as ReportRow[];
  const routine = published?.routine ?? emptyRoutine();
  const due = dueOn(routine, date);
  const about = (itemId: string, time: string) => reports.filter((r) => r.item_id === itemId && r.due_time === time);
  // Every food planned today, swaps included: what a new swap has to fit around.
  const planned: FoodEntry[] = due.flatMap(({ item, time }) => {
    const now = withSwaps(item, about(item.id, time));
    return now.kind === "meal" ? now.foods : [];
  });

  const mealFoods = (item: Item, time: string): MealFood[] => {
    if (item.kind !== "meal") return [];
    const mine = about(item.id, time);
    const current = (withSwaps(item, mine) as typeof item).foods;
    return item.foods.map((original, i) => {
      const chosen = current[i].foodId === original.foodId ? null : current[i].foodId;
      const options = swapsFor({ target: current[i], meal: [...current, original], day: planned, targets: routine.targets, allergies });
      return {
        foodId: original.foodId,
        name: foodOf(original)?.name ?? "Unknown food",
        swap: chosen ? { foodId: chosen, name: foodById(chosen)!.name } : null,
        reported: mine.some((r) => r.food_id === original.foodId),
        options: options.map((f) => ({ foodId: f.id, name: f.name, portion: f.portion })),
      };
    });
  };

  const entries: Entry[] = due.map(({ item, time }) => {
    const log = logs.find((l) => l.item_id === item.id && l.due_time === time);
    const mine = about(item.id, time);
    const { kind, title, detail, note } = log?.snapshot ?? snapshotOf(withSwaps(item, mine));
    return {
      itemId: item.id, time, kind, title, detail, note,
      done: !!log, markedBy: log?.marked_by_name ?? "", reported: mine.length > 0,
      foods: mealFoods(item, time), alternative: item.kind === "medicine" ? item.alternative : null,
      usingAlternative: item.kind === "medicine" && mine.some((r) => !!r.swap),
      early: !log && beforePlan(date, time, published),
    };
  });
  const asNeeded = asNeededOn(routine, date).map((item) => {
    const mine = about(item.id, NEEDED);
    const { title, detail, note } = snapshotOf(withSwaps(item, mine));
    return {
      itemId: item.id, title, detail, note, reported: mine.length > 0, alternative: item.alternative, usingAlternative: mine.some((r) => !!r.swap),
      taken: logs.filter((l) => l.item_id === item.id).map((l) => l.due_time),
    };
  });
  // Things done earlier today stay, even if a newer routine no longer lists them.
  for (const log of logs) {
    if (entries.some((e) => e.itemId === log.item_id && e.time === log.due_time)) continue;
    if (asNeeded.some((a) => a.itemId === log.item_id)) continue;
    const { kind, title, detail, note } = log.snapshot;
    entries.push({ itemId: log.item_id, time: log.due_time, kind, title, detail, note, done: true, markedBy: log.marked_by_name, reported: false, foods: [], alternative: null, usingAlternative: false, early: false });
  }
  entries.sort((a, b) => a.time.localeCompare(b.time) || a.title.localeCompare(b.title));
  return { date, now: manilaTime(at), published: !!published, entries, asNeeded };
}

const NOT_DUE = { ok: false as const, error: "That isn't on today's routine any more. Reload the page." };
const NO_ACCESS = { ok: false as const, error: "You don't have access to do that." };

/** In hospital, staff do the marking, so the same dose is never recorded twice. */
const IN_HOSPITAL = { ok: false as const, error: "While you're in hospital, your nurses record meals and medicines." };
const staffOnly = async (viewer: Viewer, patientId: string) => !isStaff(viewer.role) && isAdmitted(viewer.clinicId, patientId);

/** The item on today's routine that something is being said about. */
async function todays(viewer: Viewer, patientId: string, itemId: string, time: string, at = new Date()) {
  const day = await getDay(viewer, patientId, at);
  if (!day) return null;
  const published = await latest(viewer, patientId);
  const item = published?.routine.items.find((i) => i.id === itemId);
  const entry = day.entries.find((e) => e.itemId === itemId && e.time === time);
  const needed = time === NEEDED || time === "now" ? day.asNeeded.find((a) => a.itemId === itemId) : undefined;
  return { day, item, entry, needed };
}

/**
 * Records that an item was eaten or taken today. `time` "now" is for when-needed medicines. Around midnight
 * a ward also gives what is due on the day before or after, and says which with `date`.
 */
export async function mark(viewer: Viewer, patientId: string, itemId: string, time: string, date?: string, at = new Date()): Promise<Result> {
  const otherDay = date !== undefined && date !== manilaDate(at);
  if (otherDay && !(isStaff(viewer.role) && onList(date, time, at))) return NOT_DUE;
  const found = await todays(viewer, patientId, itemId, time, otherDay ? new Date(slotTime(date, time)) : at);
  if (!found) return NO_ACCESS;
  if (await staffOnly(viewer, patientId)) return IN_HOSPITAL;
  const { day, item, entry, needed } = found;
  const target = time === "now" ? needed : entry;
  if (!target || !item) return NOT_DUE;
  // The patient page must not be a way round a held or unsafe meal on the ward.
  if (item.kind === "meal" && (await isAdmitted(viewer.clinicId, patientId))) {
    const held = rows(await db().from("meal_holds").select("id").eq("clinic_id", viewer.clinicId).eq("patient_id", patientId)
      .eq("item_id", itemId).eq("due_date", day.date).is("released_at", null));
    if (held.length) return { ok: false, error: "This meal is on hold. Release it first." };
    const allergies = await foodAllergiesOf(viewer, patientId);
    const unsafe = item.foods.some((e) => { const food = foodOf(e); return !!food && allergyHits(food, allergies).length > 0; });
    if (unsafe) return { ok: false, error: "This meal has a food the patient is allergic to. Change the plan first." };
  }
  const slot = time === "now" ? NEEDED : time;
  const swaps = rows(await db().from("reports").select("item_id, due_time, food_id, swap")
    .eq("patient_id", patientId).eq("item_id", itemId).eq("due_date", day.date).eq("due_time", slot)) as unknown as ReportRow[];
  const { error } = await db().from("logs").insert({
    patient_id: patientId, clinic_id: viewer.clinicId, item_id: itemId, due_date: day.date,
    due_time: time === "now" ? day.now : time, status: "done", snapshot: snapshotOf(withSwaps(item, swaps)),
    marked_by: viewer.accountId, marked_by_name: viewer.name,
  });
  // Tapping twice is not an error.
  if (error && error.code !== "23505") throw new Error(error.message);
  return { ok: true };
}

/** Takes back a mark made today. Earlier days can't be changed. */
export async function unmark(viewer: Viewer, patientId: string, itemId: string, time: string): Promise<Result> {
  if (!(await canSee(viewer, patientId))) return NO_ACCESS;
  if (await staffOnly(viewer, patientId)) return IN_HOSPITAL;
  rows(await db().from("logs").delete()
    .eq("clinic_id", viewer.clinicId).eq("patient_id", patientId).eq("item_id", itemId)
    .eq("due_date", manilaDate()).eq("due_time", time));
  return { ok: true };
}

/**
 * Says something couldn't be had, and tells the care team. `foodId` names the food in a meal ("" for a
 * medicine). `choice` is one of the offered swaps, "alternative" for the approved medicine, or null.
 */
export async function report(
  viewer: Viewer, patientId: string, itemId: string, time: string, foodId: string, choice: string | null,
): Promise<Result> {
  const found = await todays(viewer, patientId, itemId, time);
  if (!found) return NO_ACCESS;
  if (await staffOnly(viewer, patientId)) return IN_HOSPITAL;
  const { day, item, entry, needed } = found;
  if (!item || (time === NEEDED ? !needed : !entry)) return NOT_DUE;
  if (entry?.done) return { ok: false, error: "That is already marked done. Undo it first." };

  let wanted: string;
  let swap: ReportRow["swap"] = null;
  if (item.kind === "meal") {
    const food = entry!.foods.find((f) => f.foodId === foodId);
    if (!food) return NOT_DUE;
    wanted = food.name;
    if (choice !== null) {
      const option = food.options.find((o) => o.foodId === choice);
      if (!option) return { ok: false, error: "That swap no longer fits. Reload the page and pick again." };
      swap = { foodId: option.foodId, name: option.name };
    }
  } else {
    if (foodId !== "") return NOT_DUE;
    wanted = snapshotOf(item).title;
    if (choice !== null) {
      if (choice !== "alternative" || !item.alternative) return { ok: false, error: "No alternative has been approved for this medicine." };
      swap = item.alternative;
    }
  }

  rows(await db().from("reports").upsert({
    patient_id: patientId, clinic_id: viewer.clinicId, item_id: itemId, due_date: day.date, due_time: time,
    food_id: foodId, kind: item.kind === "meal" ? "food" : "medicine", wanted, swap,
    created_by: viewer.accountId, created_by_name: viewer.name, created_at: new Date().toISOString(),
    seen_at: null, seen_by_name: null,
  }, { onConflict: "patient_id,item_id,due_date,due_time,food_id" }));
  await audit(viewer, "reported unavailable", patientId, wanted);
  return { ok: true };
}

/** "I found it after all": takes back a report made today. */
export async function unreport(viewer: Viewer, patientId: string, itemId: string, time: string, foodId: string): Promise<Result> {
  if (!(await canSee(viewer, patientId))) return NO_ACCESS;
  if (await staffOnly(viewer, patientId)) return IN_HOSPITAL;
  rows(await db().from("reports").delete()
    .eq("clinic_id", viewer.clinicId).eq("patient_id", patientId).eq("item_id", itemId)
    .eq("due_date", manilaDate()).eq("due_time", time).eq("food_id", foodId));
  return { ok: true };
}

/** The last seven days for several patients at once. Callers must already have checked who may see them. */
export async function loadProgress(clinicId: string, patientIds: string[], at = new Date()): Promise<Map<string, Progress>> {
  if (!patientIds.length) return new Map();
  const today = manilaDate(at);
  const from = weekEnding(today)[0];
  const [versionRows, logRows, reportRows, stepRows] = await Promise.all([
    db().from("routine_versions").select("patient_id, content, published_at").eq("clinic_id", clinicId).in("patient_id", patientIds).order("version"),
    db().from("logs").select("patient_id, item_id, due_date, due_time, snapshot").eq("clinic_id", clinicId).in("patient_id", patientIds).gte("due_date", from),
    db().from("reports").select("patient_id, item_id, due_date, due_time").eq("clinic_id", clinicId).in("patient_id", patientIds).gte("due_date", from).is("swap", null),
    db().from("meal_steps").select("patient_id, item_id, due_date").eq("clinic_id", clinicId).in("patient_id", patientIds).gte("due_date", from).not("not_eaten_at", "is", null),
  ]);
  const versions = rows(versionRows);
  const logs = rows(logRows);
  const reports = rows(reportRows);
  return new Map(patientIds.map((id) => [id, progressFor({
    today,
    now: manilaTime(at),
    versions: versions.filter((v) => v.patient_id === id).map((v): Version => ({ routine: v.content as Routine, publishedAt: v.published_at })),
    logs: logs.filter((l) => l.patient_id === id).map((l): Logged => ({ itemId: l.item_id, date: l.due_date, time: l.due_time, snapshot: l.snapshot as Snapshot })),
    notEaten: rows(stepRows).filter((s) => s.patient_id === id).map((s) => ({ itemId: s.item_id, date: s.due_date })),
    unavailable: reports.filter((r) => r.patient_id === id).map((r) => ({ itemId: r.item_id, date: r.due_date, time: r.due_time })),
  })]));
}

export async function getProgress(viewer: Viewer, patientId: string): Promise<Progress | null> {
  if (!(await canSee(viewer, patientId))) return null;
  return (await loadProgress(viewer.clinicId, [patientId])).get(patientId)!;
}

/** Which of the patients this person looks after have a plan in force. */
export async function publishedIds(viewer: Viewer): Promise<Set<string>> {
  const ids = await visibleIds(viewer);
  if (!ids.length) return new Set();
  return new Set(rows(await db().from("routine_versions").select("patient_id").eq("clinic_id", viewer.clinicId).in("patient_id", ids)).map((r) => r.patient_id));
}
