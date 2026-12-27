// The routine itself and the rules about it. Safe to use in the browser and on the server.
import { manilaDate, manilaTime } from "./age";
import { FOODS, type Food } from "./foods";

export const MEALS = ["Breakfast", "Lunch", "Dinner", "Snack"] as const;
export const TIMINGS = { before: "Before food", with: "With food", after: "After food", any: "With or without food" } as const;
export const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
/** An item is late this long after its time. */
export const LATE_AFTER_MINUTES = 60;

export const FEEDING_LABEL = { oral: "By mouth", tube: "Tube (enteral)", iv: "IV (parenteral)" } as const;
export type Feeding = keyof typeof FEEDING_LABEL;
/** `custom` is the plan's own copy of a food the clinic added; built-in foods are looked up by id. */
export type FoodEntry = { foodId: string; servings: number; custom?: Food };
type Common = { id: string; days: number[]; start: string; end: string; note: string };
export type MealItem = Common & { kind: "meal"; meal: (typeof MEALS)[number]; time: string; foods: FoodEntry[] };
export type MedicineItem = Common & {
  kind: "medicine";
  name: string;
  strength: string;
  amount: string;
  times: string[];
  asNeeded: boolean;
  timing: keyof typeof TIMINGS;
  /** What the care team approved to take instead. Nothing is ever suggested without this. */
  alternative: { name: string; strength: string; amount: string } | null;
};
export type Item = MealItem | MedicineItem;
export type Targets = { calories: number | null; sugarG: number | null; sodiumMg: number | null };
export type Routine = {
  prescribedBy: string; prescribedOn: string; notes: string; targets: Targets; items: Item[];
  /** Plans saved before the hospital version have none of these three. */
  diet?: string; restrictions?: string[]; feeding?: Feeding[];
};

export const dietOf = (routine: Routine) => ({
  diet: routine.diet ?? "",
  restrictions: routine.restrictions ?? [],
  feeding: routine.feeding ?? (["oral"] as Feeding[]),
});

export const emptyRoutine = (): Routine => ({
  prescribedBy: "", prescribedOn: "", notes: "", targets: { calories: null, sugarG: null, sodiumMg: null }, items: [],
});

const byId = new Map(FOODS.map((f) => [f.id, f]));
export const foodById = (id: string) => byId.get(id);
export const foodOf = (entry: FoodEntry) => byId.get(entry.foodId) ?? (entry.custom?.id === entry.foodId ? entry.custom : undefined);

export const itemTitle = (item: Item) => (item.kind === "meal" ? item.meal : `${item.name} ${item.strength}`.trim());

export const itemDetail = (item: Item) =>
  item.kind === "meal"
    ? item.foods.map((e) => `${foodOf(e)?.name ?? "Unknown food"}${e.servings !== 1 ? ` × ${e.servings}` : ""}`).join(", ")
    : `${item.amount}, ${TIMINGS[item.timing].toLowerCase()}`;

/** 0 is Sunday. */
export const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

const active = (item: Item, date: string) =>
  item.days.includes(weekday(date)) && item.start <= date && (!item.end || date <= item.end);

export type Due = { item: Item; time: string };

export function dueOn(routine: Routine, date: string): Due[] {
  return routine.items
    .filter((item) => active(item, date))
    .flatMap((item): Due[] => {
      if (item.kind === "meal") return [{ item, time: item.time }];
      return item.asNeeded ? [] : item.times.map((time) => ({ item, time }));
    })
    .sort((a, b) => a.time.localeCompare(b.time) || itemTitle(a.item).localeCompare(itemTitle(b.item)));
}

export const asNeededOn = (routine: Routine, date: string) =>
  routine.items.filter((i): i is MedicineItem => i.kind === "medicine" && i.asNeeded && active(i, date));

export const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** Due earlier on the very day the first plan reached the patient, so never actually expected of anyone. */
export function beforePlan(date: string, time: string, published: { version: number; publishedAt: string } | null): boolean {
  if (!published || published.version !== 1) return false;
  const at = new Date(published.publishedAt);
  return manilaDate(at) === date && time < manilaTime(at);
}

export type State = "done" | "late" | "due" | "upcoming";

export function entryState(time: string, now: string, done: boolean): State {
  if (done) return "done";
  const waited = minutes(now) - minutes(time);
  return waited < 0 ? "upcoming" : waited < LATE_AFTER_MINUTES ? "due" : "late";
}

/** Entries must already be in time order. */
export function groupDay<T extends { time: string; done: boolean }>(entries: T[], now: string) {
  const open = entries.filter((e) => !e.done);
  const coming = open.filter((e) => e.time > now);
  return {
    now: open.filter((e) => e.time <= now),
    next: coming.filter((e) => e.time === coming[0]?.time),
    later: coming.filter((e) => e.time !== coming[0]?.time),
    done: entries.filter((e) => e.done),
  };
}

export type Nutrition = { calories: number; sugarG: number; sodiumMg: number; /** Some value was not listed. */ partial: boolean };

export function nutrition(entries: FoodEntry[]): Nutrition {
  const total = { calories: 0, sugarG: 0, sodiumMg: 0, partial: false };
  for (const entry of entries) {
    const food = foodOf(entry);
    if (!food) continue;
    total.calories += food.calories * entry.servings;
    total.sugarG += (food.sugarG ?? 0) * entry.servings;
    total.sodiumMg += (food.sodiumMg ?? 0) * entry.servings;
    if (food.sugarG === null || food.sodiumMg === null) total.partial = true;
  }
  return total;
}

/** The most in any one day of the week, counting every meal that falls on it. */
export function busiestDay(routine: Routine): Nutrition {
  const days = [0, 1, 2, 3, 4, 5, 6].map((day) =>
    nutrition(routine.items.flatMap((i) => (i.kind === "meal" && i.days.includes(day) ? i.foods : []))));
  return {
    calories: Math.max(...days.map((d) => d.calories)),
    sugarG: Math.max(...days.map((d) => d.sugarG)),
    sodiumMg: Math.max(...days.map((d) => d.sodiumMg)),
    partial: days.some((d) => d.partial),
  };
}

// Words people type, and the groups or foods they mean.
const ALSO: Record<string, string[]> = {
  seafood: ["fish", "shellfish"], shellfish: ["shellfish"], crab: ["shellfish"], shrimp: ["shellfish"], prawn: ["shellfish"],
  nut: ["peanut"], dairy: ["milk"], lactose: ["milk"], gluten: ["wheat"], soya: ["soy"], soybean: ["soy"],
  cashew: ["nut"], almond: ["nut"], walnut: ["nut"], pistachio: ["nut"], pili: ["nut"],
  bangus: ["milkfish"], monggo: ["mung"], camote: ["sweet", "potato"], kalabasa: ["squash"],
};
const singular = (word: string) => word.replace(/([^s])s$/, "$1");
const words = (text: string) => text.toLowerCase().split(/[^a-z]+/).filter(Boolean).map(singular);

/** The allergies this food runs into. Whole words only, so "egg" is not found in "eggplant". */
export function allergyHits(food: Food, allergies: string[]): string[] {
  const has = new Set([...words(food.name), ...food.allergens.flatMap(words)]);
  return allergies.filter((allergy) =>
    words(allergy).some((word) => has.has(word) || (ALSO[word] ?? []).some((w) => has.has(w))));
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isDate = (v: unknown): v is string => typeof v === "string" && DATE.test(v) && !Number.isNaN(Date.parse(v));

class Invalid extends Error {}
function need(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Invalid(message);
}

const line = (value: unknown, max: number) => (typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, max) : "");

function target(value: unknown, max: number, label: string): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  need(Number.isFinite(n) && n > 0 && n <= max, `Check the ${label} target.`);
  return Math.round(n);
}

function cleanItem(raw: Record<string, unknown>, allergies: string[], own: Food[]): Item {
  const id = raw.id;
  need(typeof id === "string" && UUID.test(id), "Something went wrong with one item. Reload and try again.");
  const kind = raw.kind === "meal" ? "meal" : raw.kind === "medicine" ? "medicine" : null;
  need(kind, "Unknown kind of item.");
  const name = kind === "meal" ? line(raw.meal, 20) : line(raw.name, 80);
  const label = name || (kind === "meal" ? "A meal" : "A medicine");
  need(Array.isArray(raw.days), `${label}: pick at least one day.`);
  const days = [...new Set(raw.days.map(Number))].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6).sort();
  need(days.length, `${label}: pick at least one day.`);
  need(isDate(raw.start), `${label}: enter a start date.`);
  const end = line(raw.end, 10);
  need(!end || (isDate(end) && end >= raw.start), `${label}: the end date is before the start date.`);
  const common = { id, days, start: raw.start, end, note: line(raw.note, 200) };

  if (kind === "meal") {
    const meal = MEALS.find((m) => m === raw.meal);
    need(meal, "Choose breakfast, lunch, dinner or snack.");
    need(typeof raw.time === "string" && TIME.test(raw.time), `${meal}: enter a time.`);
    need(Array.isArray(raw.foods) && raw.foods.length > 0 && raw.foods.length <= 20, `${meal}: add at least one food.`);
    const foods = raw.foods.map((entry: Record<string, unknown>) => {
      const food = foodById(String(entry?.foodId)) ?? own.find((f) => f.id === entry?.foodId);
      need(food, `${meal}: one of the foods isn't in the list.`);
      const servings = Number(entry.servings);
      need(servings >= 0.25 && servings <= 10, `${meal}: check the number of portions for ${food.name}.`);
      const hit = allergyHits(food, allergies);
      need(!hit.length, `${food.name} can't be added: the patient is allergic to ${hit.join(", ")}.`);
      return { foodId: food.id, servings, ...(food.own ? { custom: food } : {}) };
    });
    return { ...common, kind, meal, time: raw.time, foods };
  }

  need(name, "Enter the medicine's name.");
  const amount = line(raw.amount, 60);
  need(amount, `${name}: say how much to take.`);
  const asNeeded = raw.asNeeded === true;
  const given = Array.isArray(raw.times) ? raw.times : [];
  const times = asNeeded ? [] : [...new Set(given.map(String))].sort();
  need(asNeeded || (times.length && times.length <= 8 && times.every((t) => TIME.test(t))), `${name}: enter a time, or mark it "when needed".`);
  const timing = (Object.keys(TIMINGS) as (keyof typeof TIMINGS)[]).find((t) => t === raw.timing) ?? "any";
  const other = raw.alternative as Record<string, unknown> | null | undefined;
  const alternative = line(other?.name, 80)
    ? { name: line(other!.name, 80), strength: line(other!.strength, 40), amount: line(other!.amount, 60) }
    : null;
  need(!alternative || alternative.amount, `${name}: say how much of the alternative to take.`);
  return { ...common, kind, name, strength: line(raw.strength, 40), amount, times, asNeeded, timing, alternative };
}

/** Rebuilds a routine from whatever was sent, keeping only known, checked fields. */
export function cleanRoutine(input: unknown, foodAllergies: string[], ownFoods: Food[] = []): { ok: true; routine: Routine } | { ok: false; error: string } {
  try {
    const raw = input as Record<string, unknown> | null;
    need(raw && typeof raw === "object" && Array.isArray(raw.items), "Nothing to save.");
    need(raw.items.length <= 60, "That is too many items for one routine.");
    const items = raw.items.map((i: Record<string, unknown>) => cleanItem(i ?? {}, foodAllergies, ownFoods));
    need(new Set(items.map((i) => i.id)).size === items.length, "Two items share an id. Reload and try again.");
    const targets = (raw.targets ?? {}) as Record<string, unknown>;
    const prescribedOn = line(raw.prescribedOn, 10);
    need(!prescribedOn || isDate(prescribedOn), "Check the prescription date.");

    const order = Object.keys(FEEDING_LABEL) as Feeding[];
    const chosen = raw.feeding === undefined ? ["oral"] : raw.feeding;
    need(Array.isArray(chosen) && chosen.length && chosen.every((f) => order.includes(f)), "Choose how the patient is fed.");
    const feeding = order.filter((f) => chosen.includes(f));
    need(feeding.includes("oral") || !items.some((i) => i.kind === "meal"), "Meals need \"By mouth\". Remove the meals, or add it.");
    const seen = new Set<string>();
    const restrictions = (Array.isArray(raw.restrictions) ? raw.restrictions : [])
      .map((r) => line(r, 60))
      .filter((r) => r && !seen.has(r.toLowerCase()) && !!seen.add(r.toLowerCase()))
      .slice(0, 12);
    return {
      ok: true,
      routine: {
        prescribedBy: line(raw.prescribedBy, 120),
        prescribedOn,
        notes: line(raw.notes, 600),
        targets: {
          calories: target(targets.calories, 6000, "calorie"),
          sugarG: target(targets.sugarG, 500, "sugar"),
          sodiumMg: target(targets.sodiumMg, 10000, "sodium"),
        },
        items,
        diet: line(raw.diet, 80),
        restrictions,
        feeding,
      },
    };
  } catch (error) {
    if (error instanceof Invalid) return { ok: false, error: error.message };
    throw error;
  }
}
