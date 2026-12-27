import { describe, expect, it } from "vitest";
import { cleanFood } from "./food-input";
import { allergyHits, cleanRoutine, itemDetail, nutrition, type Routine } from "./routine";

const input = {
  name: "  Chicken   tinola ", group: "Protein", portion: "1 bowl", calories: "180", sugarG: "", sodiumMg: "620",
  allergens: ["fish"], none: false, ingredients: "chicken, green papaya, fish sauce",
};
const food = () => {
  const result = cleanFood(input);
  if (!result.ok) throw new Error(result.error);
  return { ...result.food, id: "own-1" };
};

describe("a food added by the care team", () => {
  it("is tidied, and a figure left empty stays unknown", () => {
    expect(food()).toMatchObject({ name: "Chicken tinola", group: "Protein", portion: "1 bowl", calories: 180, sugarG: null, sodiumMg: 620, own: true });
  });

  it("can't be saved until someone has answered the allergen question", () => {
    expect(cleanFood({ ...input, allergens: [], none: false }).ok).toBe(false);
    expect(cleanFood({ ...input, allergens: ["fish"], none: true }).ok).toBe(false);
    expect(cleanFood({ ...input, allergens: [], none: true }).ok).toBe(true);
  });

  it("refuses missing or impossible values", () => {
    for (const bad of [{ name: " " }, { group: "Soup" }, { portion: "" }, { calories: "" }, { calories: "-1" }, { sodiumMg: "abc" }, { allergens: ["moon dust"] }]) {
      expect(cleanFood({ ...input, ...bad }).ok, JSON.stringify(bad)).toBe(false);
    }
  });

  it("runs into allergies by allergen, by name and by main ingredient", () => {
    expect(allergyHits(food(), ["fish"])).toEqual(["fish"]);
    expect(allergyHits(food(), ["papaya", "chicken", "egg"])).toEqual(["papaya", "chicken"]);
    const nuts = cleanFood({ ...input, allergens: ["tree nut"] });
    expect(nuts.ok && allergyHits({ ...nuts.food, id: "own-2" }, ["cashew", "nuts"])).toEqual(["cashew", "nuts"]);
  });
});

describe("a plan that uses one", () => {
  const routine = (custom?: unknown): Routine => ({
    prescribedBy: "", prescribedOn: "", notes: "", targets: { calories: null, sugarG: null, sodiumMg: null },
    items: [{ id: "00000000-0000-4000-8000-000000000001", kind: "meal", meal: "Lunch", time: "12:00", days: [1], start: "2026-12-01", end: "", note: "",
      foods: [{ foodId: "own-1", servings: 2, ...(custom ? { custom: custom as never } : {}) }] }],
  });
  const saved = (result: ReturnType<typeof cleanRoutine>) => {
    if (!result.ok) throw new Error(result.error);
    return result.routine.items[0] as Extract<Routine["items"][number], { kind: "meal" }>;
  };

  it("keeps its own copy of the food, so the meal still reads and adds up", () => {
    const item = saved(cleanRoutine(routine(), [], [food()]));
    expect(itemDetail(item)).toBe("Chicken tinola × 2");
    expect(nutrition(item.foods)).toMatchObject({ calories: 360, sodiumMg: 1240, partial: true });
  });

  it("takes the copy from the clinic's list, never from what was sent", () => {
    const forged = { ...food(), allergens: [], calories: 1 };
    const item = saved(cleanRoutine(routine(forged), [], [food()]));
    expect(item.foods[0].custom).toMatchObject({ calories: 180, allergens: expect.arrayContaining(["fish"]) });
    expect(cleanRoutine(routine(forged), [], []).ok).toBe(false);
  });

  it("is refused for a patient who is allergic to it", () => {
    expect(cleanRoutine(routine(), ["fish"], [food()]).ok).toBe(false);
  });
});
