// The clinic's own additions to the food list.
import "server-only";
import { randomUUID } from "node:crypto";
import { audit } from "./audit";
import { NO } from "./care-access";
import { db, rows } from "./db";
import { cleanFood } from "./food-input";
import type { Food } from "./foods";
import { isStaff } from "./rules";
import type { Result, Viewer } from "./types";

const COLUMNS = "id, name, food_group, portion, allergens, calories, sugar_g, sodium_mg";
type Row = { id: string; name: string; food_group: Food["group"]; portion: string; allergens: string[]; calories: number; sugar_g: number | null; sodium_mg: number | null };
const asFood = (r: Row): Food => ({
  id: r.id, name: r.name, group: r.food_group, portion: r.portion, allergens: r.allergens, calories: r.calories,
  sugarG: r.sugar_g === null ? null : Number(r.sugar_g), sodiumMg: r.sodium_mg, own: true,
});

/** Every food the clinic ever added, so that existing plans can still be checked and saved. */
export async function allFoods(clinicId: string): Promise<Food[]> {
  return (rows(await db().from("own_foods").select(COLUMNS).eq("clinic_id", clinicId).order("name")) as unknown as Row[]).map(asFood);
}

/** What can be picked for a new meal. */
export async function listFoods(viewer: Viewer): Promise<Food[]> {
  if (!isStaff(viewer.role)) return [];
  return (rows(await db().from("own_foods").select(COLUMNS).eq("clinic_id", viewer.clinicId).is("removed_at", null).order("name")) as unknown as Row[]).map(asFood);
}

export async function addFood(viewer: Viewer, input: Record<string, unknown>): Promise<Result<{ food: Food }>> {
  if (!isStaff(viewer.role)) return NO;
  const checked = cleanFood(input);
  if (!checked.ok) return checked;
  const { name, group, portion, allergens, calories, sugarG, sodiumMg } = checked.food;
  const id = `own-${randomUUID()}`;
  const { error } = await db().from("own_foods").insert({
    id, clinic_id: viewer.clinicId, name, food_group: group, portion, allergens, calories, sugar_g: sugarG, sodium_mg: sodiumMg, added_by_name: viewer.name,
  });
  if (error?.code === "23505") return { ok: false, error: `${name} is already on your list.` };
  if (error) throw new Error(error.message);
  await audit(viewer, "food added", null, name);
  return { ok: true, food: { id, ...checked.food } };
}

/** Takes a food off the list. Plans that already have it keep it. */
export async function removeFood(viewer: Viewer, id: string): Promise<Result> {
  if (!isStaff(viewer.role)) return NO;
  const found = rows(await db().from("own_foods").update({ removed_at: new Date().toISOString() })
    .eq("clinic_id", viewer.clinicId).eq("id", id).is("removed_at", null).select("name"));
  if (!found.length) return NO;
  await audit(viewer, "food removed", null, found[0].name);
  return { ok: true };
}
