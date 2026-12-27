import { describe, expect, it } from "vitest";
import { FOODS } from "./foods";
import { allergyHits, nutrition, type FoodEntry } from "./routine";
import { swapsFor } from "./swaps";

const food = (id: string) => FOODS.find((f) => f.id === id)!;
const entry = (foodId: string, servings = 1): FoodEntry => ({ foodId, servings });
const none = { calories: null, sugarG: null, sodiumMg: null };
const ids = (...args: Parameters<typeof swapsFor>) => swapsFor(...args).map((f) => f.id);

describe("food swaps", () => {
  const lunch = [entry("brown-rice"), entry("tilapia")];
  const base = { target: entry("tilapia"), meal: lunch, day: lunch, targets: none, allergies: [] as string[] };

  it("offers up to three from the same group, never the food itself", () => {
    const found = swapsFor(base);
    expect(found.length).toBe(3);
    expect(found.every((f) => f.group === "Protein" && f.id !== "tilapia")).toBe(true);
  });
  it("never offers something the patient is allergic to", () => {
    for (const f of swapsFor({ ...base, allergies: ["seafood", "egg", "peanut"] })) {
      expect(allergyHits(f, ["seafood", "egg", "peanut"]), f.id).toEqual([]);
    }
  });
  it("does not offer a food already in the meal", () => {
    const meal = [entry("tilapia"), entry("chicken-breast")];
    expect(ids({ ...base, meal, day: meal })).not.toContain("chicken-breast");
  });
  it("stays inside the day's targets", () => {
    const targets = { calories: 500, sugarG: null, sodiumMg: 100 };
    const found = swapsFor({ ...base, targets });
    expect(found.length).toBeGreaterThan(0);
    for (const f of found) {
      const total = nutrition([entry("brown-rice"), entry(f.id)]);
      expect(total.sodiumMg, f.id).toBeLessThanOrEqual(100);
      expect(total.calories, f.id).toBeLessThanOrEqual(500);
    }
    expect(found.map((f) => f.id)).not.toContain("sardines");
  });
  it("may not raise a figure that is already over its target", () => {
    const targets = { calories: null, sugarG: null, sodiumMg: 1 };
    for (const f of swapsFor({ ...base, targets })) expect(f.sodiumMg!, f.id).toBeLessThanOrEqual(food("tilapia").sodiumMg!);
  });
  it("puts the closest in calories first", () => {
    const [first, second] = swapsFor(base);
    const gap = (f: { calories: number }) => Math.abs(f.calories - food("tilapia").calories);
    expect(gap(first)).toBeLessThanOrEqual(gap(second));
  });
  it("offers fish for fish before other proteins", () => {
    expect(swapsFor(base).every((f) => f.allergens.includes("fish"))).toBe(true);
  });
  it("never swaps nuts for meat or fish, or the other way round", () => {
    const beef = entry("beef-loin");
    for (const target of [entry("tilapia"), entry("chicken-breast"), beef]) {
      expect(ids({ ...base, target, meal: [target], day: [target] })).not.toEqual(expect.arrayContaining(["peanuts"]));
      expect(ids({ ...base, target, meal: [target], day: [target] })).not.toContain("peanut-butter");
    }
    const nut = entry("peanuts");
    expect(ids({ ...base, target: nut, meal: [nut], day: [nut] })).toEqual(["peanut-butter"]);
  });
  it("offers nothing for a food it does not know", () => expect(swapsFor({ ...base, target: entry("nope") })).toEqual([]));
});
