import { describe, expect, it } from "vitest";
import { progressFor, weekEnding } from "./progress";
import type { Routine } from "./routine";

const ALL = [0, 1, 2, 3, 4, 5, 6];
const meal = "00000000-0000-4000-8000-000000000001";
const med = "00000000-0000-4000-8000-000000000002";
const routine: Routine = {
  prescribedBy: "", prescribedOn: "", notes: "", targets: { calories: 1600, sugarG: 40, sodiumMg: 1500 },
  items: [
    { id: meal, kind: "meal", meal: "Breakfast", time: "07:00", foods: [{ foodId: "banana", servings: 1 }], days: ALL, start: "2026-01-01", end: "", note: "" },
    { id: med, kind: "medicine", name: "Metformin", strength: "500 mg", amount: "1 tablet", times: ["19:00"], asNeeded: false, timing: "with", days: ALL, start: "2026-01-01", end: "", note: "", alternative: null },
  ],
};
const TODAY = "2026-12-27";
// Published at 09:00 in Manila on the 25th, so that morning's breakfast was never expected.
const versions = [{ routine, publishedAt: "2026-12-25T01:00:00Z" }];
const eaten = (date: string) => ({
  itemId: meal, date, time: "07:00",
  snapshot: { kind: "meal" as const, title: "Breakfast", detail: "Banana", note: "", foods: [{ foodId: "banana", servings: 1 }] },
});

describe("the week so far", () => {
  const week = progressFor({
    versions, today: TODAY, now: "12:00",
    logs: [eaten("2026-12-26"), eaten("2026-12-27")],
    unavailable: [{ itemId: med, date: "2026-12-26", time: "19:00" }],
  });

  it("covers seven days ending today", () => {
    expect(weekEnding(TODAY)).toHaveLength(7);
    expect(weekEnding(TODAY)[0]).toBe("2026-12-21");
    expect(week.days.map((d) => d.date)).toEqual(weekEnding(TODAY));
  });
  it("counts only what has come due since publishing", () => {
    // Breakfasts: the 26th and 27th (the 25th was before publishing). Medicine: 25th and 26th (tonight's isn't due).
    expect(week.meals).toEqual({ done: 2, due: 2 });
    expect(week.medicines).toEqual({ done: 0, due: 2 });
    expect(week.byMeal).toEqual([{ meal: "Breakfast", done: 2, due: 2 }]);
  });
  it("lists what was not marked, newest first, noting what was unavailable", () => {
    expect(week.missed.map((m) => [m.date, m.title, m.unavailable])).toEqual([
      ["2026-12-26", "Metformin 500 mg", true],
      ["2026-12-25", "Metformin 500 mg", false],
    ]);
  });
  it("does not call a meal the nurse marked as not eaten unmarked", () => {
    const w = progressFor({ versions, today: TODAY, now: "12:00", logs: [], unavailable: [], notEaten: [{ itemId: meal, date: "2026-12-26", time: "07:00" }] });
    expect(w.missed.some((m) => m.date === "2026-12-26" && m.title === "Breakfast")).toBe(false);
    expect(w.meals.due).toBe(2);
    expect(w.meals.done).toBe(0);
  });
  it("adds up what was eaten each day", () => {
    expect(week.days.at(-1)!.eaten.calories).toBeGreaterThan(0);
    expect(week.days.at(-3)!.eaten.calories).toBe(0);
    expect(week.targets.calories).toBe(1600);
  });
  it("counts an item as waiting today once it is an hour past", () => {
    const at = (now: string) => progressFor({ versions, today: TODAY, now, logs: [], unavailable: [] }).meals.due;
    expect(at("07:30")).toBe(1);
    expect(at("08:00")).toBe(2);
  });
  it("is empty without a published routine", () => {
    const empty = progressFor({ versions: [], today: TODAY, now: "12:00", logs: [], unavailable: [] });
    expect(empty.meals.due + empty.medicines.due + empty.missed.length).toBe(0);
  });
  it("judges a past day by the routine of that day", () => {
    const later: Routine = { ...routine, items: [routine.items[0]] };
    const both = progressFor({
      versions: [...versions, { routine: later, publishedAt: "2026-12-27T00:00:00Z" }],
      today: TODAY, now: "23:00", logs: [], unavailable: [],
    });
    expect(both.medicines.due).toBe(2);
  });
});
