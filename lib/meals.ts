// The nurses' station and the kitchen. Tickets are worked out from the published plan when a screen loads.
import "server-only";
import { createHash } from "node:crypto";
import { manilaDate } from "./age";
import { audit } from "./audit";
import { db, rows } from "./db";
import { canSee, visibleIds } from "./people";
import { snapshotOf } from "./progress";
import { getDay } from "./routines";
import { allergyHits, dietOf, foodOf, type Feeding, type Routine } from "./routine";
import { isStaff } from "./rules";
import { datesInView, LOOK_BACK, mealSlots, NOTICE_MINUTES, noticeOut, onList, slotTime, type Slot } from "./tickets";
import type { Result, Role, Viewer } from "./types";

const HOUR = 3_600_000;
const LOOK_AHEAD = 12 * HOUR;
export const HOLD_KINDS = { wrong: "Wrong food", unavailable: "Not available", condition: "Patient's condition changed", other: "Other" } as const;
export type HoldKind = keyof typeof HOLD_KINDS;

export type Reply = { sender: string; role: Role; body: string; at: string };
export type Hold = { id: string; kind: HoldKind; detail: string; by: string; role: Role; at: string; replies: Reply[] };

export type Ticket = {
  patientId: string; itemId: string; date: string; time: string; meal: string; at: number;
  name: string; ward: string; room: string; allergies: string[]; diet: string; restrictions: string[]; feeding: Feeding[];
  foods: { name: string; portion: string; servings: number }[]; note: string;
  /** Fingerprint of everything above. Send it back with an action, so nobody acts on an old ticket. */
  print: string;
  ready: string; checked: string;
  /** Something was done against an earlier version of this ticket. */
  changed: boolean;
  hold: Hold | null;
  /** Foods here that the patient is now allergic to. */
  conflicts: string[];
};
export type Away = { patientId: string; name: string; ward: string; room: string };
export type NoTray = Away & { feeding: Feeding[] };
export type Cancelled = { id: number; name: string; label: string; date: string };
/** A medicine due now or within the hour, not yet recorded. */
export type DueMedicine = { patientId: string; name: string; room: string; itemId: string; date: string; time: string; title: string; detail: string };
export type Station = { ward: { id: string; name: string }; tickets: Ticket[]; medicines: DueMedicine[]; noPlan: Away[]; noTray: NoTray[] };
export type Kitchen = { tickets: Ticket[]; noPlan: Away[]; noTray: NoTray[]; cancelled: Cancelled[] };
export type MealRef = { patientId: string; itemId: string; date: string; print: string };

type Inpatient = {
  id: string; name: string; wardId: string; ward: string; room: string; allergies: string[];
  /** Nothing before this was the hospital's to serve. */
  since: number;
  routine: Routine | null;
};

const NO = { ok: false as const, error: "You don't have access to do that." };
const CHANGED = { ok: false as const, error: "This meal has changed. Look at it again." };
const HELD = { ok: false as const, error: "This meal is on hold." };

async function inpatients(clinicId: string, only: { wardId?: string; patientId?: string } = {}): Promise<Inpatient[]> {
  let query = db().from("admissions").select("patient_id, ward_id, room, first_arrived_at").eq("clinic_id", clinicId).in("status", ["arrived", "transferring"]);
  if (only.wardId) query = query.eq("ward_id", only.wardId);
  if (only.patientId) query = query.eq("patient_id", only.patientId);
  const stays = rows(await query);
  if (!stays.length) return [];
  const ids = stays.map((s) => s.patient_id as string);
  const [names, records, versions, wards] = await Promise.all([
    db().from("accounts").select("id, name").eq("clinic_id", clinicId).in("id", ids),
    db().from("patients").select("id, food_allergies").eq("clinic_id", clinicId).in("id", ids),
    db().from("routine_versions").select("patient_id, content, published_at").eq("clinic_id", clinicId).in("patient_id", ids).order("version"),
    db().from("wards").select("id, name").eq("clinic_id", clinicId),
  ]);
  return stays.map((s) => {
    const mine = rows(versions).filter((v) => v.patient_id === s.patient_id);
    return {
      id: s.patient_id,
      name: rows(names).find((n) => n.id === s.patient_id)?.name ?? "Patient",
      wardId: s.ward_id,
      ward: rows(wards).find((w) => w.id === s.ward_id)?.name ?? "",
      room: s.room ?? "",
      allergies: rows(records).find((r) => r.id === s.patient_id)?.food_allergies ?? [],
      since: Math.max(Date.parse(s.first_arrived_at), mine.length ? Date.parse(mine[0].published_at) : 0),
      routine: (mine.at(-1)?.content as Routine | undefined) ?? null,
    };
  });
}

const fingerprint = (p: Inpatient, slot: Slot) => {
  const { diet, restrictions, feeding } = dietOf(p.routine!);
  const facts = [
    slot.item.foods.map((f) => [f.foodId, f.servings]), slot.time, slot.item.note, [...p.allergies].sort(),
    diet, restrictions, feeding, p.wardId, p.room,
  ];
  return createHash("sha256").update(JSON.stringify(facts)).digest("hex").slice(0, 16);
};

/** Meals due between `from` and `to`, leaving out those already eaten or recorded as not eaten. */
async function tickets(clinicId: string, patients: Inpatient[], from: number, to: number): Promise<Ticket[]> {
  const found = patients.flatMap((p) => (p.routine ? mealSlots(p.routine, Math.max(from, p.since), to).map((slot) => ({ p, slot })) : []));
  if (!found.length) return [];
  const ids = [...new Set(found.map((f) => f.p.id))];
  const dates = [...new Set(found.map((f) => f.slot.date))];
  const [steps, logs, holds] = await Promise.all([
    db().from("meal_steps").select("patient_id, item_id, due_date, ready_print, ready_by_name, checked_print, checked_by_name, not_eaten_at")
      .eq("clinic_id", clinicId).in("patient_id", ids).in("due_date", dates),
    db().from("logs").select("patient_id, item_id, due_date").eq("clinic_id", clinicId).in("patient_id", ids).in("due_date", dates),
    db().from("meal_holds").select("id, patient_id, item_id, due_date, kind, detail, opened_by_name, opened_by_role, opened_at")
      .eq("clinic_id", clinicId).in("patient_id", ids).in("due_date", dates).is("released_at", null),
  ]);
  const open = rows(holds);
  const replies = open.length
    ? rows(await db().from("hold_replies").select("hold_id, sender_name, sender_role, body, created_at").eq("clinic_id", clinicId).in("hold_id", open.map((h) => h.id)).order("created_at"))
    : [];
  const same = (p: Inpatient, slot: Slot) => (r: { patient_id: string; item_id: string; due_date: string }) =>
    r.patient_id === p.id && r.item_id === slot.item.id && r.due_date === slot.date;

  return found.flatMap(({ p, slot }) => {
    const step = rows(steps).find(same(p, slot));
    if (step?.not_eaten_at || rows(logs).some(same(p, slot))) return [];
    const print = fingerprint(p, slot);
    const hold = open.find(same(p, slot));
    const foods = slot.item.foods.flatMap((e) => {
      const food = foodOf(e);
      return food ? [{ food, servings: e.servings }] : [];
    });
    const { diet, restrictions, feeding } = dietOf(p.routine!);
    return [{
      patientId: p.id, itemId: slot.item.id, date: slot.date, time: slot.time, meal: slot.item.meal, at: slot.at,
      name: p.name, ward: p.ward, room: p.room, allergies: p.allergies, diet, restrictions, feeding,
      foods: foods.map(({ food, servings }) => ({ name: food.name, portion: food.portion, servings })),
      note: slot.item.note,
      print,
      ready: step?.ready_print === print ? (step.ready_by_name as string) : "",
      checked: step?.checked_print === print ? (step.checked_by_name as string) : "",
      changed: [step?.ready_print, step?.checked_print].some((x) => !!x && x !== print),
      hold: hold
        ? {
            id: hold.id, kind: hold.kind as HoldKind, detail: hold.detail, by: hold.opened_by_name, role: hold.opened_by_role as Role, at: hold.opened_at,
            replies: replies.filter((r) => r.hold_id === hold.id).map((r) => ({ sender: r.sender_name, role: r.sender_role as Role, body: r.body, at: r.created_at })),
          }
        : null,
      conflicts: foods.filter(({ food }) => allergyHits(food, p.allergies).length).map(({ food }) => food.name),
    }];
  }).sort((a, b) => a.at - b.at || a.room.localeCompare(b.room, undefined, { numeric: true }));
}

const away = (p: Inpatient): Away => ({ patientId: p.id, name: p.name, ward: p.ward, room: p.room });
const unplanned = (patients: Inpatient[]) => patients.filter((p) => !p.routine).map(away);
const unfed = (patients: Inpatient[]): NoTray[] =>
  patients.flatMap((p) => (p.routine && !dietOf(p.routine).feeding.includes("oral") ? [{ ...away(p), feeding: dietOf(p.routine).feeding }] : []));

async function dueMedicines(viewer: Viewer, patients: Inpatient[], at: Date): Promise<DueMedicine[]> {
  const found = await Promise.all(patients.flatMap((p) => datesInView(at).map(async (date) => {
    const day = await getDay(viewer, p.id, new Date(slotTime(date, "12:00")));
    return (day?.entries ?? []).flatMap((e) =>
      e.kind !== "medicine" || e.done || slotTime(date, e.time) < p.since || !onList(date, e.time, at) ? []
        : [{ patientId: p.id, name: p.name, room: p.room, itemId: e.itemId, date, time: e.time, title: e.title, detail: e.detail }]);
  })));
  return found.flat().sort((a, b) => slotTime(a.date, a.time) - slotTime(b.date, b.time));
}

export async function stationMeals(viewer: Viewer, at = new Date()): Promise<Station | null> {
  if (viewer.role !== "nurse" || !viewer.wardId) return null;
  const [patients, ward] = await Promise.all([
    inpatients(viewer.clinicId, { wardId: viewer.wardId }),
    db().from("wards").select("id, name").eq("clinic_id", viewer.clinicId).eq("id", viewer.wardId),
  ]);
  const [found] = rows(ward);
  if (!found) return null;
  const now = at.getTime();
  const list = await tickets(viewer.clinicId, patients, now - LOOK_BACK, now + NOTICE_MINUTES * 60_000);
  return { ward: found, tickets: list.filter((t) => noticeOut(t.at, now)), medicines: await dueMedicines(viewer, patients, at), noPlan: unplanned(patients), noTray: unfed(patients) };
}

export async function kitchenBoard(viewer: Viewer, at = new Date()): Promise<Kitchen | null> {
  if (viewer.role !== "kitchen") return null;
  const patients = await inpatients(viewer.clinicId);
  const now = at.getTime();
  return {
    tickets: await tickets(viewer.clinicId, patients, now - LOOK_BACK, now + LOOK_AHEAD),
    noPlan: unplanned(patients),
    noTray: unfed(patients),
    cancelled: await cancelled(viewer.clinicId, patients, at),
  };
}

/** Trays already made for a meal that is no longer on anyone's plan. */
async function cancelled(clinicId: string, patients: Inpatient[], at: Date): Promise<Cancelled[]> {
  const made = rows(await db().from("meal_steps").select("id, patient_id, item_id, due_date, label")
    .eq("clinic_id", clinicId).not("ready_print", "is", null).is("not_eaten_at", null).gte("due_date", manilaDate(at)));
  if (!made.length) return [];
  const eaten = rows(await db().from("logs").select("patient_id, item_id, due_date").eq("clinic_id", clinicId).in("patient_id", made.map((m) => m.patient_id)).gte("due_date", manilaDate(at)));
  const gone = made.filter((m) => {
    if (eaten.some((l) => l.patient_id === m.patient_id && l.item_id === m.item_id && l.due_date === m.due_date)) return false;
    const p = patients.find((x) => x.id === m.patient_id);
    const start = Date.parse(`${m.due_date}T00:00:00+08:00`);
    return !p?.routine || !mealSlots(p.routine, start, start + 24 * HOUR - 1).some((s) => s.item.id === m.item_id);
  });
  if (!gone.length) return [];
  const names = rows(await db().from("accounts").select("id, name").eq("clinic_id", clinicId).in("id", gone.map((g) => g.patient_id)));
  return gone.map((g) => ({ id: g.id, name: names.find((n) => n.id === g.patient_id)?.name ?? "Patient", label: g.label, date: g.due_date }));
}

/** The ticket an action is about, as it stands now. */
async function current(viewer: Viewer, ref: MealRef, at: Date): Promise<Ticket | null> {
  const patients = await inpatients(viewer.clinicId, { patientId: ref.patientId });
  const now = at.getTime();
  return (await tickets(viewer.clinicId, patients, now - LOOK_BACK, now + LOOK_AHEAD))
    .find((t) => t.itemId === ref.itemId && t.date === ref.date) ?? null;
}

const isBedside = async (viewer: Viewer, patientId: string) =>
  (viewer.role === "nurse" || viewer.role === "doctor") && canSee(viewer, patientId);

const writeStep = async (viewer: Viewer, t: Ticket, change: Record<string, unknown>) =>
  rows(await db().from("meal_steps").upsert({
    clinic_id: viewer.clinicId, patient_id: t.patientId, item_id: t.itemId, due_date: t.date, label: t.meal,
    updated_at: new Date().toISOString(), ...change,
  }, { onConflict: "patient_id,item_id,due_date" }));

/** Ready and checked only count on a ticket that is current, safe and not held. */
async function blocked(t: Ticket | null, ref: MealRef): Promise<{ ok: false; error: string } | null> {
  if (!t || t.print !== ref.print) return CHANGED;
  if (t.hold) return HELD;
  if (t.conflicts.length) return { ok: false, error: `The patient is allergic to ${t.conflicts.join(", ")}. The plan has to change.` };
  return null;
}

export async function markReady(viewer: Viewer, ref: MealRef, at = new Date()): Promise<Result> {
  if (viewer.role !== "kitchen") return NO;
  const t = await current(viewer, ref, at);
  const no = await blocked(t, ref);
  if (no) return no;
  await writeStep(viewer, t!, { ready_print: t!.print, ready_by_name: viewer.name, ...(t!.checked ? {} : { checked_print: null, checked_by_name: null }) });
  await audit(viewer, "tray ready", t!.patientId, t!.meal);
  return { ok: true };
}

export async function markChecked(viewer: Viewer, ref: MealRef, at = new Date()): Promise<Result> {
  if (!(await isBedside(viewer, ref.patientId))) return NO;
  const t = await current(viewer, ref, at);
  const no = await blocked(t, ref);
  if (no) return no;
  await writeStep(viewer, t!, { checked_print: t!.print, checked_by_name: viewer.name, ...(t!.ready ? {} : { ready_print: null, ready_by_name: null }) });
  await audit(viewer, "meal checked", t!.patientId, t!.meal);
  return { ok: true };
}

export async function markEaten(viewer: Viewer, ref: MealRef, at = new Date()): Promise<Result> {
  if (!(await isBedside(viewer, ref.patientId))) return NO;
  const t = await current(viewer, ref, at);
  const no = await blocked(t, ref);
  if (no) return no;
  const [latest] = rows(await db().from("routine_versions").select("content").eq("clinic_id", viewer.clinicId).eq("patient_id", t!.patientId).order("version", { ascending: false }).limit(1));
  const item = (latest.content as Routine).items.find((i) => i.id === t!.itemId)!;
  const { error } = await db().from("logs").insert({
    patient_id: t!.patientId, clinic_id: viewer.clinicId, item_id: t!.itemId, due_date: t!.date, due_time: t!.time,
    status: "done", snapshot: snapshotOf(item), marked_by: viewer.accountId, marked_by_name: viewer.name,
  });
  if (error && error.code !== "23505") throw new Error(error.message);
  await audit(viewer, "meal eaten", t!.patientId, t!.meal);
  return { ok: true };
}

export async function markNotEaten(viewer: Viewer, ref: MealRef, reason: string, at = new Date()): Promise<Result> {
  if (!(await isBedside(viewer, ref.patientId))) return NO;
  const t = await current(viewer, ref, at);
  if (!t || t.print !== ref.print) return CHANGED;
  const text = reason.trim();
  if (!text || text.length > 200) return { ok: false, error: "Say why, in a few words." };
  await writeStep(viewer, t, { not_eaten_reason: text, not_eaten_by_name: viewer.name, not_eaten_at: new Date().toISOString() });
  await audit(viewer, "meal not eaten", t.patientId, text);
  return { ok: true };
}

/** Stops a meal. The kitchen may raise one too, but only clinical staff can release it. */
export async function holdMeal(viewer: Viewer, ref: MealRef, kind: string, detail: string, at = new Date()): Promise<Result> {
  if (viewer.role !== "kitchen" && !(isStaff(viewer.role) && (await canSee(viewer, ref.patientId)))) return NO;
  const t = await current(viewer, ref, at);
  if (!t) return CHANGED;
  if (!(kind in HOLD_KINDS)) return { ok: false, error: "Choose what is wrong." };
  const text = detail.trim();
  if (!text || text.length > 400) return { ok: false, error: "Describe the problem, up to 400 characters." };
  const { error } = await db().from("meal_holds").insert({
    clinic_id: viewer.clinicId, patient_id: t.patientId, item_id: t.itemId, due_date: t.date, label: t.meal,
    kind, detail: text, opened_by_name: viewer.name, opened_by_role: viewer.role,
  });
  if (error?.code === "23505") return { ok: false, error: "This meal is already on hold." };
  if (error) throw new Error(error.message);
  // Whatever was done before the problem has to be done again.
  await writeStep(viewer, t, { ready_print: null, ready_by_name: null, checked_print: null, checked_by_name: null });
  await audit(viewer, "meal held", t.patientId, `${HOLD_KINDS[kind as HoldKind]}: ${text}`);
  return { ok: true };
}

const openHold = async (viewer: Viewer, id: string) =>
  rows(await db().from("meal_holds").select("id, patient_id, label").eq("clinic_id", viewer.clinicId).eq("id", id).is("released_at", null))[0];

export async function replyToHold(viewer: Viewer, holdId: string, body: string): Promise<Result> {
  const hold = await openHold(viewer, holdId);
  if (!hold) return NO;
  if (viewer.role !== "kitchen" && !(isStaff(viewer.role) && (await canSee(viewer, hold.patient_id)))) return NO;
  const text = body.trim();
  if (!text || text.length > 400) return { ok: false, error: "Write a reply, up to 400 characters." };
  rows(await db().from("hold_replies").insert({ clinic_id: viewer.clinicId, hold_id: holdId, sender_name: viewer.name, sender_role: viewer.role, body: text }));
  return { ok: true };
}

export async function releaseHold(viewer: Viewer, holdId: string): Promise<Result> {
  if (!isStaff(viewer.role)) return NO;
  const hold = await openHold(viewer, holdId);
  if (!hold || !(await canSee(viewer, hold.patient_id))) return NO;
  rows(await db().from("meal_holds").update({ released_at: new Date().toISOString(), released_by_name: viewer.name }).eq("id", holdId));
  await audit(viewer, "meal released", hold.patient_id, hold.label);
  return { ok: true };
}

export type OpenHold = { id: string; patientId: string; patient: string; meal: string; date: string; kind: HoldKind; detail: string; by: string; at: string; replies: Reply[] };

/** Meals on hold among the patients this person looks after. */
export async function listHolds(viewer: Viewer): Promise<OpenHold[]> {
  if (!isStaff(viewer.role)) return [];
  const ids = await visibleIds(viewer);
  if (!ids.length) return [];
  const holds = rows(await db().from("meal_holds").select("id, patient_id, label, due_date, kind, detail, opened_by_name, opened_at")
    .eq("clinic_id", viewer.clinicId).in("patient_id", ids).is("released_at", null).order("opened_at", { ascending: false }));
  if (!holds.length) return [];
  const [names, replies] = await Promise.all([
    db().from("accounts").select("id, name").eq("clinic_id", viewer.clinicId).in("id", holds.map((h) => h.patient_id)),
    db().from("hold_replies").select("hold_id, sender_name, sender_role, body, created_at").eq("clinic_id", viewer.clinicId).in("hold_id", holds.map((h) => h.id)).order("created_at"),
  ]);
  return holds.map((h) => ({
    id: h.id, patientId: h.patient_id, patient: rows(names).find((n) => n.id === h.patient_id)?.name ?? "Patient",
    meal: h.label, date: h.due_date, kind: h.kind as HoldKind, detail: h.detail, by: h.opened_by_name, at: h.opened_at,
    replies: rows(replies).filter((r) => r.hold_id === h.id).map((r) => ({ sender: r.sender_name, role: r.sender_role as Role, body: r.body, at: r.created_at })),
  }));
}

export async function clearCancelled(viewer: Viewer, id: number): Promise<Result> {
  if (viewer.role !== "kitchen") return NO;
  const cleared = rows(await db().from("meal_steps").update({ ready_print: null, ready_by_name: null }).eq("clinic_id", viewer.clinicId).eq("id", id).select("id"));
  return cleared.length ? { ok: true } : NO;
}
