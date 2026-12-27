// The sample wards: made-up inpatients, with a meal always due within the hour.
import { randomUUID } from "node:crypto";
import { manilaDate, manilaTime } from "./age";
import { db, rows } from "./db";
import type { Feeding, MealItem, MedicineItem, Routine } from "./routine";

type Who = Record<string, { id: string; name: string }>;
const ALL = [0, 1, 2, 3, 4, 5, 6];

export async function seedHospital(clinic_id: string, who: Who) {
  const wards = rows(await db().from("wards").insert([{ clinic_id, name: "Ward 3A" }, { clinic_id, name: "Ward 3B" }]).select("id, name"));
  const ward = (name: string) => wards.find((w) => w.name === name)!.id as string;
  for (const [nurse, name] of [["nurse-joy", "Ward 3A"], ["nurse-ben", "Ward 3B"]]) {
    rows(await db().from("accounts").update({ ward_id: ward(name) }).eq("id", who[nurse].id));
  }

  const born = (age: number) => `${Number(manilaDate().slice(0, 4)) - age}-03-15`;
  const inpatients = ["teresa", "andres", "grace", "noel"];
  rows(await db().from("patients").insert([
    { id: who.teresa.id, clinic_id, birth_date: born(58), food_allergies: ["shrimp"], medicine_allergies: "" },
    { id: who.andres.id, clinic_id, birth_date: born(71), food_allergies: [], medicine_allergies: "Aspirin" },
    { id: who.grace.id, clinic_id, birth_date: born(45), food_allergies: ["peanut"], medicine_allergies: "" },
    { id: who.noel.id, clinic_id, birth_date: born(63), food_allergies: ["egg"], medicine_allergies: "" },
  ]));
  rows(await db().from("care_team").insert(inpatients.map((p) => ({ clinic_id, patient_id: who[p].id, staff_id: who["dr-sy"].id }))));

  const now = Date.now();
  const soon = (minutes: number) => manilaTime(new Date(now + minutes * 60_000));
  const since = new Date(now - 5 * 60_000).toISOString();
  const start = manilaDate(new Date(now - 86_400_000));
  const stay = (patient: string, name: string, room: string) => ({
    clinic_id, patient_id: who[patient].id, status: "arrived", ward_id: ward(name), room,
    first_arrived_at: since, arrived_at: since, admitted_by_name: who["dr-sy"].name,
  });
  rows(await db().from("admissions").insert([stay("teresa", "Ward 3A", "302"), stay("andres", "Ward 3A", "305"), stay("grace", "Ward 3B", "101")]));
  rows(await db().from("admissions").insert({
    clinic_id, patient_id: who.noel.id, status: "expected", next_ward_id: ward("Ward 3A"), next_room: "310", admitted_by_name: who["dr-sy"].name,
  }));

  const meal = (name: MealItem["meal"], time: string, foods: string[], note = ""): MealItem => ({
    id: randomUUID(), kind: "meal", meal: name, time, days: ALL, start, end: "", note, foods: foods.map((foodId) => ({ foodId, servings: 1 })),
  });
  const medicine = (name: string, strength: string, amount: string, times: string[]): MedicineItem => ({
    id: randomUUID(), kind: "medicine", name, strength, amount, times, asNeeded: false, timing: "after", days: ALL, start, end: "", note: "", alternative: null,
  });
  const plan = (diet: string, restrictions: string[], feeding: Feeding[], items: Routine["items"], notes = ""): Routine => ({
    prescribedBy: who["dr-sy"].name, prescribedOn: start, notes, targets: { calories: null, sugarG: null, sodiumMg: null },
    diet, restrictions, feeding, items,
  });

  const routines: [string, Routine][] = [
    ["teresa", plan("Low salt", ["Soft food", "No added salt"], ["oral"], [
      meal("Snack", soon(40), ["banana", "yogurt"], "Cut the banana into small pieces."),
      meal("Dinner", "18:00", ["white-rice", "chicken-breast", "squash"]),
      meal("Breakfast", "07:00", ["oatmeal", "papaya"]),
      meal("Lunch", "12:00", ["brown-rice", "tilapia", "malunggay"]),
      medicine("Losartan", "50 mg", "1 tablet", [soon(30)]),
    ])],
    ["andres", plan("Tube feeding", ["Nothing by mouth"], ["tube"], [medicine("Metoprolol", "25 mg", "1 tablet, crushed, by tube", ["08:00", "20:00"])])],
    ["grace", plan("Diabetic", ["No added sugar"], ["oral"], [
      meal("Snack", soon(50), ["apple", "low-fat-milk"]),
      meal("Dinner", "18:30", ["brown-rice", "milkfish", "green-beans"]),
      meal("Breakfast", "07:00", ["wheat-bread", "boiled-egg"]),
      meal("Lunch", "12:00", ["brown-rice", "chicken-breast", "cabbage"]),
      medicine("Metformin", "500 mg", "1 tablet", ["07:30", "19:00"]),
    ])],
  ];
  // The snack that is always due soon replaces any fixed meal it would sit on top of.
  const gap = (a: string, b: string) => Math.abs(Date.parse(`2000-01-01T${a}Z`) - Date.parse(`2000-01-01T${b}Z`)) / 60_000;
  for (const [, routine] of routines) {
    const snack = routine.items.find((i): i is MealItem => i.kind === "meal" && i.meal === "Snack");
    if (snack) routine.items = routine.items.filter((i) => i === snack || i.kind !== "meal" || gap(i.time, snack.time) > 90);
  }
  const by = { published_by: who["dr-sy"].id, published_by_name: who["dr-sy"].name };
  const records = routines.map(([patient, content]) => ({ clinic_id, patient_id: who[patient].id, content }));
  rows(await db().from("routine_drafts").insert(records.map((r) => ({ ...r, updated_by: by.published_by, updated_by_name: by.published_by_name }))));
  rows(await db().from("routine_versions").insert(records.map((r) => ({ ...r, ...by, version: 1, published_at: since }))));

  // Andres is fed by tube: a feed due soon, and what has gone in and out so far.
  const nurse = who["nurse-joy"].name;
  const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
  rows(await db().from("feed_orders").insert({
    clinic_id, patient_id: who.andres.id, route: "tube", product: "Standard polymeric formula", amount_ml: 250, rate: "100 mL/hr",
    times: [soon(45)], note: "Flush the tube before and after.", ordered_by_name: who.dietitian.name,
  }));
  const fluid = (patient: string, direction: string, category: string, amount_ml: number, minutes: number) =>
    ({ clinic_id, patient_id: who[patient].id, direction, category, amount_ml, at: ago(minutes), recorded_by_name: nurse });
  rows(await db().from("fluids").insert([
    fluid("andres", "in", "tube", 250, 200), fluid("andres", "out", "urine", 320, 120),
    fluid("teresa", "in", "drink", 240, 90), fluid("teresa", "out", "urine", 300, 30),
  ]));

  const lab = (patient: string, test: string, result: string, unit: string) =>
    ({ clinic_id, patient_id: who[patient].id, test, result, unit, taken_on: start, recorded_by_name: nurse });
  rows(await db().from("lab_results").insert([
    lab("teresa", "Fasting blood sugar", "98", "mg/dL"), lab("teresa", "Sodium", "141", "mmol/L"), lab("teresa", "Potassium", "4.2", "mmol/L"),
    lab("andres", "Albumin", "3.1", "g/dL"), lab("grace", "HbA1c", "7.4", "%"),
  ]));

  // Teresa has limits typed by her doctor, and one reading over them.
  rows(await db().from("vital_plans").insert({
    clinic_id, patient_id: who.teresa.id, limits: { temp: { max: 38 }, sys: { min: 90, max: 140 } }, every_minutes: 240, set_by_name: who["dr-sy"].name,
  }));
  rows(await db().from("vitals").insert([
    { clinic_id, patient_id: who.teresa.id, at: ago(730), readings: { temp: 36.8, pulse: 78, sys: 124, dia: 78 }, breaches: [], recorded_by_name: nurse },
    { clinic_id, patient_id: who.teresa.id, at: ago(490), readings: { temp: 36.9, pulse: 80, sys: 130, dia: 82 }, breaches: [], recorded_by_name: nurse },
    { clinic_id, patient_id: who.teresa.id, at: ago(250), readings: { temp: 37.1, pulse: 82, sys: 128, dia: 80 }, breaches: [], recorded_by_name: nurse },
    { clinic_id, patient_id: who.teresa.id, at: ago(12), readings: { temp: 38.4, pulse: 96, sys: 132, dia: 84 }, breaches: [{ key: "temp", label: "Temperature", value: 38.4, limit: 38, side: "above" }], recorded_by_name: nurse },
  ]));
}
