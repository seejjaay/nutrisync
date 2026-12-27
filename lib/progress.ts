// How the last seven days went. Worked out when a page loads; nothing runs on a schedule.
import { manilaDate, manilaTime } from "./age";
import { dueOn, itemDetail, itemTitle, LATE_AFTER_MINUTES, MEALS, minutes, nutrition, type FoodEntry, type Routine, type Targets } from "./routine";

export type Version = { routine: Routine; publishedAt: string };
export type Snapshot = { kind: "meal" | "medicine"; title: string; detail: string; note: string; foods?: FoodEntry[] };
export type Logged = { itemId: string; date: string; time: string; snapshot: Snapshot };
export type Count = { done: number; due: number };
export type Missed = { date: string; time: string; title: string; kind: "meal" | "medicine"; unavailable: boolean };

export type Progress = {
  days: ({ date: string; eaten: { calories: number; sugarG: number; sodiumMg: number } } & Count)[];
  meals: Count;
  medicines: Count;
  byMeal: ({ meal: string } & Count)[];
  missed: Missed[];
  targets: Targets;
};

export function weekEnding(today: string): string[] {
  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date(`${today}T00:00:00Z`);
    day.setUTCDate(day.getUTCDate() - (6 - i));
    return day.toISOString().slice(0, 10);
  });
}

/** `versions` oldest first. `unavailable` marks items the patient reported they couldn't get. */
export function progressFor({ versions, logs, unavailable, notEaten = [], today, now }: {
  versions: Version[]; logs: Logged[]; unavailable: { itemId: string; date: string; time: string }[]; today: string; now: string;
  /** Meals a nurse recorded as not eaten: they count, but they aren't unmarked. */
  notEaten?: { itemId: string; date: string; time?: string }[];
}): Progress {
  const published = versions.map((v) => ({ routine: v.routine, date: manilaDate(new Date(v.publishedAt)), time: manilaTime(new Date(v.publishedAt)) }));
  const first = published[0];
  const meals = { done: 0, due: 0 };
  const medicines = { done: 0, due: 0 };
  const byMeal = new Map<string, Count>();
  const missed: Missed[] = [];
  const key = (itemId: string, date: string, time: string) => `${itemId} ${date} ${time}`;
  const gone = new Set(unavailable.map((u) => key(u.itemId, u.date, u.time)));

  const days = weekEnding(today).map((date) => {
    // The routine of that day: the last one published on or before it.
    const version = published.filter((v) => v.date <= date).at(-1);
    const done = logs.filter((l) => l.date === date);
    const expected = version ? dueOn(version.routine, date) : [];
    const rows = expected.map(({ item, time }) => ({
      itemId: item.id, time, title: itemTitle(item), kind: item.kind,
      done: done.some((l) => l.itemId === item.id && l.time === time),
    }));
    // Something marked, then dropped from the routine, still counts as done.
    for (const log of done) {
      if (!expected.some((e) => e.item.id === log.itemId && e.time === log.time) && expected.length && log.snapshot.kind === "meal")
        rows.push({ itemId: log.itemId, time: log.time, title: log.snapshot.title, kind: log.snapshot.kind, done: true });
    }

    const count = { done: 0, due: 0 };
    for (const row of rows) {
      // Nothing is expected from before the very first routine was published.
      const early = first && date === first.date && row.time < first.time;
      const settled = row.done || (!early && (date < today || minutes(now) - minutes(row.time) >= LATE_AFTER_MINUTES));
      if (!settled) continue;
      const totals = [count, row.kind === "meal" ? meals : medicines];
      if (row.kind === "meal") {
        const meal = byMeal.get(row.title) ?? { done: 0, due: 0 };
        byMeal.set(row.title, meal);
        totals.push(meal);
      }
      for (const total of totals) {
        total.due += 1;
        if (row.done) total.done += 1;
      }
      if (!row.done && !notEaten.some((n) => n.itemId === row.itemId && n.date === date)) missed.push({ date, time: row.time, title: row.title, kind: row.kind, unavailable: gone.has(key(row.itemId, date, row.time)) });
    }
    const { calories, sugarG, sodiumMg } = nutrition(done.flatMap((l) => l.snapshot.foods ?? []));
    return { date, ...count, eaten: { calories, sugarG, sodiumMg } };
  });

  return {
    days,
    meals,
    medicines,
    byMeal: MEALS.filter((m) => byMeal.has(m)).map((meal) => ({ meal, ...byMeal.get(meal)! })),
    missed: missed.sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`)),
    targets: published.at(-1)?.routine.targets ?? { calories: null, sugarG: null, sodiumMg: null },
  };
}

/** What a log keeps: how the item read at the time, and the foods it held. */
export function snapshotOf(item: Routine["items"][number]): Snapshot {
  const base = { kind: item.kind, title: itemTitle(item), detail: itemDetail(item), note: item.note };
  return item.kind === "meal" ? { ...base, foods: item.foods } : base;
}
