// Checks a food typed in by the care team. Safe to use in the browser and on the server.
import type { Food } from "./foods";

export const GROUPS: Food["group"][] = ["Grains", "Protein", "Vegetables", "Fruit", "Dairy", "Drinks"];
export const ALLERGENS = ["fish", "shellfish", "peanut", "tree nut", "milk", "egg", "wheat", "soy", "sesame"];

const line = (value: unknown, max: number) => (typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, max) : "");

class Invalid extends Error {}
function need(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Invalid(message);
}

/** A whole or decimal figure, or null when left empty: nothing is ever guessed. */
function figure(value: unknown, max: number, label: string): number | null {
  if (value === "" || value === null || value === undefined) return null;
  const n = Number(value);
  need(Number.isFinite(n) && n >= 0 && n <= max, `Check the ${label}.`);
  return Math.round(n * 10) / 10;
}

export function cleanFood(input: Record<string, unknown>): { ok: true; food: Omit<Food, "id"> } | { ok: false; error: string } {
  try {
    const name = line(input.name, 80);
    need(name, "Enter the food's name.");
    const group = GROUPS.find((g) => g === input.group);
    need(group, "Choose a food group.");
    const portion = line(input.portion, 60);
    need(portion, "Say how much one portion is.");
    const calories = figure(input.calories, 5000, "calories");
    need(calories !== null, "Enter the calories in one portion.");
    const sodium = figure(input.sodiumMg, 20000, "sodium");
    const ticked = Array.isArray(input.allergens) ? input.allergens.map(String) : [];
    need(ticked.every((a) => ALLERGENS.includes(a)), "Unknown allergen.");
    need(input.none === true ? !ticked.length : ticked.length, "Tick the allergens it has, or \"None of these\".");
    const ingredients = line(input.ingredients, 300).split(",").map((i) => i.trim().toLowerCase()).filter(Boolean).slice(0, 20);
    return {
      ok: true,
      food: {
        name, group, portion, allergens: [...new Set([...ticked, ...ingredients])], calories: Math.round(calories),
        sugarG: figure(input.sugarG, 500, "sugar"), sodiumMg: sodium === null ? null : Math.round(sodium), own: true,
      },
    };
  } catch (error) {
    if (error instanceof Invalid) return { ok: false, error: error.message };
    throw error;
  }
}
