// Tube and IV feeding, and what goes in and comes out.
import "server-only";
import { manilaDate } from "./age";
import { audit } from "./audit";
import { isBedside, isClinical, NO, wardPatients } from "./care-access";
import { db, rows } from "./db";
import { datesInView, onList, slotTime } from "./tickets";
import { dietOf, type Routine } from "./routine";
import type { Result, Viewer } from "./types";

export const CATEGORIES = { in: ["drink", "tube", "iv", "other"], out: ["urine", "vomit", "drain", "other"] } as const;
export const CATEGORY_LABEL: Record<string, string> = { drink: "Drinks", tube: "Tube feed", iv: "IV", other: "Other", urine: "Urine", vomit: "Vomit", drain: "Drain" };
export const ROUTE_LABEL = { tube: "Tube (enteral)", iv: "IV (parenteral)" } as const;
export type Route = keyof typeof ROUTE_LABEL;

export type FeedOrder = {
  id: string; route: Route; product: string; amountMl: number; rate: string; times: string[]; note: string; orderedBy: string;
  slots: { date: string; time: string; given: { amountMl: number; by: string } | null }[];
};
export type FluidEntry = { id: number; direction: "in" | "out"; category: string; amountMl: number; at: string; by: string; struck: string | null; struckBy: string | null };
export type Total = { in: number; out: number };
export type FeedingChart = { orders: FeedOrder[]; entries: FluidEntry[]; today: Total; last24: Total };
export type DueFeed = { orderId: string; patientId: string; name: string; room: string; route: Route; product: string; amountMl: number; rate: string; date: string; time: string; note: string };

const DAY = 86_400_000;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const whole = (value: unknown, min: number, max: number) => {
  const n = Number(value);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
};
const clean = (value: unknown, max: number) => String(value ?? "").trim().replace(/\s+/g, " ").slice(0, max);

export async function addFeedOrder(viewer: Viewer, patientId: string, input: {
  route: string; product: string; amountMl: number; rate: string; times: string[]; note: string;
}): Promise<Result> {
  if (!(await isClinical(viewer, patientId))) return NO;
  const route = input.route === "tube" || input.route === "iv" ? input.route : null;
  if (!route) return { ok: false, error: "Choose tube or IV." };
  const [latest] = rows(await db().from("routine_versions").select("content").eq("clinic_id", viewer.clinicId).eq("patient_id", patientId).order("version", { ascending: false }).limit(1));
  if (!latest || !dietOf(latest.content as Routine).feeding.includes(route))
    return { ok: false, error: `Add "${ROUTE_LABEL[route]}" to the feeding method on the plan and publish it first.` };
  const product = clean(input.product, 120);
  if (!product) return { ok: false, error: "Name the feed or solution." };
  const amount = whole(input.amountMl, 1, 5000);
  if (!amount) return { ok: false, error: "Enter the amount in mL, up to 5000." };
  const times = [...new Set(input.times.map((t) => t.trim()).filter(Boolean))].sort();
  if (!times.length || times.length > 12 || !times.every((t) => TIME.test(t))) return { ok: false, error: "Enter at least one time." };
  rows(await db().from("feed_orders").insert({
    clinic_id: viewer.clinicId, patient_id: patientId, route, product, amount_ml: amount, rate: clean(input.rate, 60), times,
    note: clean(input.note, 200), ordered_by_name: viewer.name,
  }));
  await audit(viewer, "feed ordered", patientId, `${route} ${product} ${amount} mL`);
  return { ok: true };
}

const activeOrder = async (clinicId: string, id: string) =>
  rows(await db().from("feed_orders").select("id, patient_id, route, times, product").eq("clinic_id", clinicId).eq("id", id).is("stopped_at", null))[0];

export async function stopFeedOrder(viewer: Viewer, orderId: string): Promise<Result> {
  const order = await activeOrder(viewer.clinicId, orderId);
  if (!order || !(await isClinical(viewer, order.patient_id))) return NO;
  rows(await db().from("feed_orders").update({ stopped_at: new Date().toISOString(), stopped_by_name: viewer.name }).eq("id", orderId));
  await audit(viewer, "feed stopped", order.patient_id, order.product);
  return { ok: true };
}

/** Records a scheduled feed as given, against the day it was due. It counts as intake once, never twice. */
export async function giveFeed(viewer: Viewer, orderId: string, date: string, time: string, amountMl: number, at = new Date()): Promise<Result> {
  const order = await activeOrder(viewer.clinicId, orderId);
  if (!order || !(await isBedside(viewer, order.patient_id))) return NO;
  if (!(order.times as string[]).includes(time)) return { ok: false, error: "That isn't one of the scheduled times." };
  if (date !== manilaDate(at) && !onList(date, time, at)) return { ok: false, error: "That feed isn't due now. Reload the page." };
  const amount = whole(amountMl, 0, 5000);
  if (amount === null) return { ok: false, error: "Enter the amount actually given, in mL." };
  const { error } = await db().from("fluids").insert({
    clinic_id: viewer.clinicId, patient_id: order.patient_id, direction: "in", category: order.route, amount_ml: amount,
    at: at.toISOString(), feed_order_id: orderId, due_date: date, due_time: time, recorded_by_name: viewer.name,
  });
  if (error?.code === "23505") return { ok: false, error: "That feed is already recorded." };
  if (error) throw new Error(error.message);
  await audit(viewer, "feed given", order.patient_id, `${order.product} ${amount} mL`);
  return { ok: true };
}

export async function recordFluid(viewer: Viewer, patientId: string, input: { direction: string; category: string; amountMl: number }): Promise<Result> {
  if (!(await isBedside(viewer, patientId))) return NO;
  const direction = input.direction === "in" || input.direction === "out" ? input.direction : null;
  if (!direction || !(CATEGORIES[direction] as readonly string[]).includes(input.category)) return { ok: false, error: "Choose what it was." };
  const amount = whole(input.amountMl, 1, 5000);
  if (!amount) return { ok: false, error: "Enter the amount in mL, up to 5000." };
  rows(await db().from("fluids").insert({
    clinic_id: viewer.clinicId, patient_id: patientId, direction, category: input.category, amount_ml: amount, recorded_by_name: viewer.name,
  }));
  return { ok: true };
}

export async function strikeFluid(viewer: Viewer, id: number, reason: string): Promise<Result> {
  if (!Number.isInteger(id)) return NO;
  const [entry] = rows(await db().from("fluids").select("patient_id").eq("clinic_id", viewer.clinicId).eq("id", id).is("struck_at", null));
  if (!entry || !(await isBedside(viewer, entry.patient_id))) return NO;
  const text = clean(reason, 200);
  if (!text) return { ok: false, error: "Say why it is wrong." };
  rows(await db().from("fluids").update({ struck_at: new Date().toISOString(), struck_by_name: viewer.name, struck_reason: text }).eq("id", id));
  await audit(viewer, "fluid entry struck", entry.patient_id, text);
  return { ok: true };
}

export async function getFeeding(viewer: Viewer, patientId: string, at = new Date()): Promise<FeedingChart | null> {
  if (!(await isClinical(viewer, patientId))) return null;
  const today = manilaDate(at);
  const [orders, fluids] = await Promise.all([
    db().from("feed_orders").select("id, route, product, amount_ml, rate, times, note, ordered_by_name, created_at")
      .eq("clinic_id", viewer.clinicId).eq("patient_id", patientId).is("stopped_at", null).order("created_at"),
    db().from("fluids").select("id, direction, category, amount_ml, at, recorded_by_name, struck_reason, struck_by_name, feed_order_id, due_date, due_time")
      .eq("clinic_id", viewer.clinicId).eq("patient_id", patientId).gte("at", new Date(at.getTime() - 2 * DAY).toISOString()).order("at", { ascending: false }),
  ]);
  const list = rows(fluids);
  const total = (keep: (e: (typeof list)[number]) => boolean): Total =>
    list.filter((e) => !e.struck_reason && keep(e)).reduce((t, e) => ({ ...t, [e.direction]: t[e.direction as "in" | "out"] + e.amount_ml }), { in: 0, out: 0 });
  return {
    orders: rows(orders).map((o) => ({
      id: o.id, route: o.route, product: o.product, amountMl: o.amount_ml, rate: o.rate, times: o.times, note: o.note, orderedBy: o.ordered_by_name,
      // Today's since the feed was ordered, and any from the day before or after that the ward has to deal with now.
      slots: datesInView(at).flatMap((date) => (o.times as string[])
        .filter((time) => slotTime(date, time) >= Date.parse(o.created_at) - 60_000 && (date === today || onList(date, time, at)))
        .map((time) => {
          const f = list.find((x) => x.feed_order_id === o.id && x.due_date === date && x.due_time === time && !x.struck_reason);
          return { date, time, given: f ? { amountMl: f.amount_ml, by: f.recorded_by_name } : null };
        })).sort((a, b) => slotTime(a.date, a.time) - slotTime(b.date, b.time)),
    })),
    entries: list.filter((e) => Date.parse(e.at) >= at.getTime() - DAY).map((e) => ({
      id: e.id, direction: e.direction, category: e.category, amountMl: e.amount_ml, at: e.at, by: e.recorded_by_name, struck: e.struck_reason, struckBy: e.struck_by_name,
    })),
    today: total((e) => manilaDate(new Date(e.at)) === today),
    last24: total((e) => Date.parse(e.at) >= at.getTime() - DAY),
  };
}

/** Feeds in this nurse's ward due within the hour, or earlier today and not recorded. */
export async function stationFeeds(viewer: Viewer, at = new Date()): Promise<DueFeed[]> {
  const patients = await wardPatients(viewer);
  if (!patients.length) return [];
  const ids = patients.map((p) => p.id);
  const dates = datesInView(at);
  const [orders, given] = await Promise.all([
    db().from("feed_orders").select("id, patient_id, route, product, amount_ml, rate, times, note, created_at").eq("clinic_id", viewer.clinicId).in("patient_id", ids).is("stopped_at", null),
    db().from("fluids").select("feed_order_id, due_date, due_time").eq("clinic_id", viewer.clinicId).in("patient_id", ids).in("due_date", dates).is("struck_at", null),
  ]);
  return rows(orders).flatMap((o) => {
    const p = patients.find((x) => x.id === o.patient_id)!;
    const from = Math.max(p.since, Date.parse(o.created_at));
    return dates.flatMap((date) => (o.times as string[]).flatMap((time) => {
      if (slotTime(date, time) < from - 60_000 || !onList(date, time, at)) return [];
      if (rows(given).some((g) => g.feed_order_id === o.id && g.due_date === date && g.due_time === time)) return [];
      return [{ orderId: o.id, patientId: p.id, name: p.name, room: p.room, route: o.route as Route, product: o.product, amountMl: o.amount_ml, rate: o.rate, date, time, note: o.note }];
    }));
  }).sort((a, b) => slotTime(a.date, a.time) - slotTime(b.date, b.time));
}
