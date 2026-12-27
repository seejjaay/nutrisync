import { FOODS, type Food } from "./foods";
import { allergyHits, foodById, nutrition, type FoodEntry, type Targets } from "./routine";

const KEYS = ["calories", "sugarG", "sodiumMg"] as const;

// Nuts share a food group with meat and fish, but don't stand in for them at a meal.
const isNut = (food: Food) => food.allergens.includes("peanut");

/**
 * Up to three foods to eat instead of one that isn't available: same group, no allergy, and none of the
 * day's targets pushed over (or further over). `meal` and `day` are what is planned, this food included.
 */
export function swapsFor({ target, meal, day, targets, allergies }: {
  target: FoodEntry; meal: FoodEntry[]; day: FoodEntry[]; targets: Targets; allergies: string[];
}): Food[] {
  const original = foodById(target.foodId);
  if (!original) return [];
  const planned = nutrition(day);
  const rest = (key: (typeof KEYS)[number]) => planned[key] - (original[key] ?? 0) * target.servings;
  const inMeal = new Set(meal.map((e) => e.foodId));

  const fits = (food: Food) =>
    KEYS.every((key) => {
      const limit = targets[key];
      if (limit === null) return true;
      // Without a sodium figure there is no way to know it fits.
      if (food[key] === null) return key !== "sodiumMg";
      return rest(key) + food[key]! * target.servings <= Math.max(limit, planned[key]);
    });

  const gap = (food: Food) => Math.abs(food.calories - original.calories);
  // Fish for fish first, then whatever is closest in calories.
  const unlike = (food: Food) => Number(food.allergens.includes("fish") !== original.allergens.includes("fish"));
  return FOODS.filter((f) => f.group === original.group && isNut(f) === isNut(original) && !inMeal.has(f.id) && !allergyHits(f, allergies).length && fits(f))
    .sort((a, b) => unlike(a) - unlike(b) || gap(a) - gap(b))
    .slice(0, 3);
}
