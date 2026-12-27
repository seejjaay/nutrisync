import { describe, expect, it } from "vitest";
import { FOODS } from "./foods";
import { allergyHits, asNeededOn, beforePlan, cleanRoutine, dueOn, entryState, groupDay, nutrition, type Routine, weekday } from "./routine";

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const food = (key: string) => FOODS.find((f) => f.id === key)!;
const ALL = [0, 1, 2, 3, 4, 5, 6];
const routine: Routine = {
  prescribedBy: "Dr. A", prescribedOn: "2026-12-01", notes: "",
  targets: { calories: 1600, sugarG: 30, sodiumMg: 1500 },
  items: [
    { id: id(1), kind: "meal", meal: "Breakfast", time: "07:00", foods: [{ foodId: "oatmeal", servings: 1 }, { foodId: "banana", servings: 2 }], days: ALL, start: "2026-12-01", end: "", note: "" },
    { id: id(2), kind: "medicine", name: "Metformin", strength: "500 mg", amount: "1 tablet", times: ["19:00", "07:30"], asNeeded: false, timing: "with", days: [1], start: "2026-12-01", end: "2026-12-31", note: "", alternative: null },
    { id: id(3), kind: "medicine", name: "Salbutamol", strength: "", amount: "2 puffs", times: [], asNeeded: true, timing: "any", days: ALL, start: "2026-12-01", end: "", note: "", alternative: null },
  ],
};
const MONDAY = "2026-12-28";
const TUESDAY = "2026-12-29";

describe("what is due", () => {
  it("knows the weekday of a date", () => expect(weekday(MONDAY)).toBe(1));
  it("lists each time of each item, earliest first", () => {
    expect(dueOn(routine, MONDAY).map((e) => `${e.time} ${e.item.id.slice(-1)}`)).toEqual(["07:00 1", "07:30 2", "19:00 2"]);
  });
  it("leaves out other weekdays and dates outside the course", () => {
    expect(dueOn(routine, TUESDAY).map((e) => e.time)).toEqual(["07:00"]);
    expect(dueOn(routine, "2027-01-04").map((e) => e.time)).toEqual(["07:00"]);
    expect(dueOn(routine, "2026-11-30")).toEqual([]);
  });
  it("keeps as-needed medicines apart", () => {
    expect(asNeededOn(routine, MONDAY).map((m) => m.name)).toEqual(["Salbutamol"]);
  });
});

describe("the first day of a plan", () => {
  const first = { version: 1, publishedAt: "2026-12-28T06:30:00Z" }; // 2:30 PM in Manila
  it("expects nothing from before the plan reached the patient", () => {
    expect(beforePlan("2026-12-28", "07:00", first)).toBe(true);
    expect(beforePlan("2026-12-28", "15:00", first)).toBe(false);
    expect(beforePlan("2026-12-29", "07:00", first)).toBe(false);
  });
  it("does not apply to later versions or a missing plan", () => {
    expect(beforePlan("2026-12-28", "07:00", { ...first, version: 2 })).toBe(false);
    expect(beforePlan("2026-12-28", "07:00", null)).toBe(false);
  });
});

describe("item states", () => {
  it("is upcoming, then due, then late after an hour", () => {
    expect(entryState("07:00", "06:59", false)).toBe("upcoming");
    expect(entryState("07:00", "07:00", false)).toBe("due");
    expect(entryState("07:00", "07:59", false)).toBe("due");
    expect(entryState("07:00", "08:00", false)).toBe("late");
    expect(entryState("07:00", "23:00", true)).toBe("done");
  });
  it("groups a day into now, next, later and done", () => {
    const at = (time: string, done = false) => ({ time, done });
    const g = groupDay([at("06:00", true), at("07:00"), at("12:00"), at("12:00"), at("19:00")], "08:30");
    expect(g.now.map((e) => e.time)).toEqual(["07:00"]);
    expect(g.next.map((e) => e.time)).toEqual(["12:00", "12:00"]);
    expect(g.later.map((e) => e.time)).toEqual(["19:00"]);
    expect(g.done.map((e) => e.time)).toEqual(["06:00"]);
  });
});

describe("nutrition", () => {
  it("adds up servings and says when a value is unknown", () => {
    const total = nutrition([{ foodId: "banana", servings: 2 }, { foodId: "milkfish", servings: 1 }]);
    expect(total.calories).toBe(food("banana").calories * 2 + food("milkfish").calories);
    expect(total.sugarG).toBeCloseTo(food("banana").sugarG! * 2);
    expect(total.partial).toBe(true);
  });
});

describe("allergies", () => {
  const hits = (key: string, allergy: string) => allergyHits(food(key), [allergy]).length > 0;
  it("catches the food, its allergen group and plurals", () => {
    expect(hits("peanut-butter", "peanut")).toBe(true);
    expect(hits("peanuts", "Peanuts")).toBe(true);
    expect(hits("peanuts", "nuts")).toBe(true);
    expect(hits("shrimp", "seafood")).toBe(true);
    expect(hits("tilapia", "seafood")).toBe(true);
    expect(hits("yogurt", "dairy")).toBe(true);
    expect(hits("wheat-bread", "gluten")).toBe(true);
    expect(hits("shrimp", "crab")).toBe(true);
    expect(hits("milkfish", "milkfish")).toBe(true);
  });
  it("does not confuse look-alike words", () => {
    expect(hits("eggplant", "egg")).toBe(false);
    expect(hits("milkfish", "milk")).toBe(false);
    expect(hits("apple", "pineapple")).toBe(false);
  });
});

describe("checking what was typed", () => {
  const clean = (change: (r: Routine) => void, allergies: string[] = []) => {
    const copy = structuredClone(routine);
    change(copy);
    return cleanRoutine(copy, allergies);
  };
  const meal = (r: Routine) => r.items[0] as Extract<Routine["items"][number], { kind: "meal" }>;
  const med = (r: Routine) => r.items[1] as Extract<Routine["items"][number], { kind: "medicine" }>;

  it("accepts a sound routine", () => expect(clean(() => {}).ok).toBe(true));
  it("refuses a food the patient is allergic to, and names it", () => {
    const result = clean(() => {}, ["banana"]);
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toContain("Banana");
  });
  it.each([
    ["a bad time", (r: Routine) => { meal(r).time = "25:00"; }],
    ["no days", (r: Routine) => { meal(r).days = []; }],
    ["an unknown food", (r: Routine) => { meal(r).foods = [{ foodId: "nope", servings: 1 }]; }],
    ["a meal with no food", (r: Routine) => { meal(r).foods = []; }],
    ["a silly portion", (r: Routine) => { meal(r).foods[0].servings = 50; }],
    ["a medicine with no name", (r: Routine) => { med(r).name = "  "; }],
    ["a medicine with no amount", (r: Routine) => { med(r).amount = ""; }],
    ["a medicine with no time", (r: Routine) => { med(r).times = []; }],
    ["an end before the start", (r: Routine) => { med(r).end = "2026-01-01"; }],
    ["two items with the same id", (r: Routine) => { r.items[1].id = r.items[0].id; }],
    ["a negative target", (r: Routine) => { r.targets.calories = -5; }],
  ])("refuses %s", (_, change) => expect(clean(change).ok).toBe(false));

  it("drops fields it does not know", () => {
    const result = cleanRoutine({ ...routine, sneaky: 1, items: [{ ...routine.items[0], sneaky: 2 }] }, []);
    expect(result.ok && JSON.stringify(result.routine).includes("sneaky")).toBe(false);
  });
  it("refuses something that is not a routine", () => {
    expect(cleanRoutine(null, []).ok).toBe(false);
    expect(cleanRoutine({ items: "x" }, []).ok).toBe(false);
  });
});
