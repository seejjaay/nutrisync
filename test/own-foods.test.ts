import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createSession, viewerFromToken } from "@/lib/auth";
import { db } from "@/lib/db";
import { addFood, allFoods, listFoods, removeFood } from "@/lib/own-foods";
import { addPatient, addStaff } from "@/lib/people";
import type { Routine } from "@/lib/routine";
import { getDay, getEditor, saveRoutine } from "@/lib/routines";
import type { Viewer } from "@/lib/types";

const run = `f${Date.now().toString(36)}`;
const email = (who: string) => `${who}.${run}@test.invalid`;
const clinics: string[] = [];

async function asViewer(accountId: string): Promise<Viewer> {
  const viewer = await viewerFromToken("real", await createSession(accountId));
  if (!viewer) throw new Error("no viewer");
  return viewer;
}
function ok<T>(result: ({ ok: true } & T) | { ok: false; error: string }) {
  if (!result.ok) throw new Error(result.error);
  return result;
}
async function newClinic(tag: string) {
  const clinic = await db().from("clinics").insert({ kind: "real", name: `Test ${tag} ${run}` }).select("id").single();
  clinics.push(clinic.data!.id);
  const account = await db().from("accounts")
    .insert({ clinic_id: clinic.data!.id, kind: "real", role: "doctor", name: `Dr ${tag}`, email: email(`doc-${tag}`) }).select("id").single();
  return asViewer(account.data!.id);
}

let doctor: Viewer, outsider: Viewer, dietitian: Viewer, cook: Viewer, patient: Viewer, patientId: string, foodId: string;
const input = { name: "Chicken tinola", group: "Protein", portion: "1 bowl", calories: 180, sugarG: "", sodiumMg: 620, allergens: ["fish"], none: false, ingredients: "" };
const lunch = (id: string): Routine => ({
  prescribedBy: "", prescribedOn: "", notes: "", targets: { calories: null, sugarG: null, sodiumMg: null },
  items: [{ id: "00000000-0000-4000-8000-000000000001", kind: "meal", meal: "Lunch", time: "12:00", days: [0, 1, 2, 3, 4, 5, 6], start: "2026-12-01", end: "", note: "", foods: [{ foodId: id, servings: 1 }] }],
});

beforeAll(async () => {
  doctor = await newClinic("a");
  outsider = await newClinic("b");
  dietitian = await asViewer(ok(await addStaff(doctor, { name: "Diet", email: email("diet"), role: "dietitian" })).id);
  cook = await asViewer(ok(await addStaff(doctor, { name: "Cook", email: email("cook"), role: "kitchen" })).id);
  patientId = ok(await addPatient(doctor, { name: "Pat", email: email("pat"), birthDate: "1964-03-01", foodAllergies: [], medicineAllergies: "" })).id;
  patient = await asViewer(patientId);
});

afterAll(async () => {
  if (clinics.length) await db().from("clinics").delete().in("id", clinics);
});

describe("the clinic's own foods", () => {
  it("are added by clinical staff, once per name", async () => {
    for (const who of [cook, patient]) expect((await addFood(who, input)).ok, who.name).toBe(false);
    foodId = ok(await addFood(dietitian, input)).food.id;
    expect(foodId).toMatch(/^own-/);
    expect((await addFood(doctor, { ...input, name: "chicken TINOLA" })).ok).toBe(false);
  });

  it("belong to that clinic only", async () => {
    expect((await listFoods(doctor)).map((f) => f.name)).toEqual(["Chicken tinola"]);
    expect(await listFoods(outsider)).toEqual([]);
    expect(await listFoods(patient)).toEqual([]);
    expect((await removeFood(outsider, foodId)).ok).toBe(false);
  });

  it("go into a plan and reach the patient's day", async () => {
    expect((await saveRoutine(doctor, patientId, 0, lunch("own-nothing"), true)).ok).toBe(false);
    ok(await saveRoutine(doctor, patientId, 0, lunch(foodId), true));
    expect((await getDay(patient, patientId))!.entries[0]).toMatchObject({ detail: "Chicken tinola" });
    expect((await getEditor(doctor, patientId))!.unpublished).toBe(false);
  });

  it("stay readable in plans after being taken off the list", async () => {
    ok(await removeFood(doctor, foodId));
    expect(await listFoods(doctor)).toEqual([]);
    expect((await allFoods(doctor.clinicId)).map((f) => f.name)).toEqual(["Chicken tinola"]);
    const editor = (await getEditor(doctor, patientId))!;
    ok(await saveRoutine(doctor, patientId, editor.revision, editor.routine, true));
  });
});
