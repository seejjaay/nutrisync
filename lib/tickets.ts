// Which meals fall in a stretch of time. Safe to use anywhere; times are milliseconds.
import { manilaDate } from "./age";
import { dietOf, dueOn, type MealItem, type Routine } from "./routine";

/** A meal shows on the nurses' station this long before it is due. */
export const NOTICE_MINUTES = 60;

export type Slot = { item: MealItem; date: string; time: string; at: number };

export const noticeOut = (mealAt: number, now: number) => mealAt - now <= NOTICE_MINUTES * 60_000;

/** Something nobody recorded stays on a ward's list this long, even once the date has changed. */
export const LOOK_BACK = 12 * 3_600_000;

export const slotTime = (date: string, time: string) => Date.parse(`${date}T${time}:00+08:00`);

/** The dates a ward has to look at: today, and the day before or after when midnight is near enough to matter. */
export const datesInView = (at: Date) =>
  [...new Set([at.getTime() - LOOK_BACK, at.getTime(), at.getTime() + NOTICE_MINUTES * 60_000].map((t) => manilaDate(new Date(t))))];

/** Whether something due then belongs on the ward's list now. Anything from earlier today does. */
export function onList(date: string, time: string, at: Date): boolean {
  const due = slotTime(date, time);
  return noticeOut(due, at.getTime()) && (date === manilaDate(at) || at.getTime() - due <= LOOK_BACK);
}

export function mealSlots(routine: Routine, from: number, to: number): Slot[] {
  if (!dietOf(routine).feeding.includes("oral")) return [];
  const last = manilaDate(new Date(to));
  const slots: Slot[] = [];
  for (let day = new Date(`${manilaDate(new Date(from))}T00:00:00Z`); day.toISOString().slice(0, 10) <= last; day.setUTCDate(day.getUTCDate() + 1)) {
    const date = day.toISOString().slice(0, 10);
    for (const { item, time } of dueOn(routine, date)) {
      const at = Date.parse(`${date}T${time}:00+08:00`);
      if (item.kind === "meal" && at >= from && at <= to) slots.push({ item, date, time, at });
    }
  }
  return slots.sort((a, b) => a.at - b.at);
}
