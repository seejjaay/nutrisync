import { randomUUID } from "node:crypto";
import type { MealItem, MedicineItem, Routine } from "./routine";

// Sample routines for the demo patients. Made up for illustration, not advice.
const ALL = [0, 1, 2, 3, 4, 5, 6];

export function sampleRoutines(start: string, doctor: string): { rosa: Routine; miko: Routine } {
  const meal = (name: MealItem["meal"], time: string, foods: [string, number?][], note = ""): MealItem => ({
    id: randomUUID(), kind: "meal", meal: name, time, days: ALL, start, end: "", note,
    foods: foods.map(([foodId, servings = 1]) => ({ foodId, servings })),
  });
  const medicine = (name: string, strength: string, amount: string, times: string[], extra: Partial<MedicineItem> = {}): MedicineItem => ({
    id: randomUUID(), kind: "medicine", name, strength, amount, times, asNeeded: false, timing: "after",
    days: ALL, start, end: "", note: "", alternative: null, ...extra,
  });
  const base = { prescribedBy: doctor, prescribedOn: start };

  return {
    rosa: {
      ...base,
      notes: "Less salt and sugar. Drink water through the day.",
      targets: { calories: 1600, sugarG: 50, sodiumMg: 1500 },
      items: [
        meal("Breakfast", "07:00", [["oatmeal"], ["banana"], ["boiled-egg"]]),
        medicine("Metformin", "500 mg", "1 tablet", ["07:30", "19:00"], { timing: "with" }),
        medicine("Losartan", "50 mg", "1 tablet", ["08:00"], { alternative: { name: "Losartan", strength: "25 mg", amount: "2 tablets" } }),
        meal("Lunch", "12:00", [["brown-rice"], ["tilapia"], ["malunggay"]], "Steam or grill the fish."),
        meal("Snack", "15:30", [["guava"], ["yogurt"]]),
        meal("Dinner", "18:30", [["brown-rice"], ["chicken-breast"], ["green-beans"]]),
      ],
    },
    miko: {
      ...base,
      notes: "Peanut allergy. Check labels before any packaged food.",
      targets: { calories: 1700, sugarG: 60, sodiumMg: 1800 },
      items: [
        meal("Breakfast", "07:00", [["white-rice"], ["boiled-egg"], ["low-fat-milk"]]),
        meal("Lunch", "12:00", [["white-rice"], ["chicken-breast"], ["carrots"]]),
        meal("Snack", "15:00", [["banana"], ["yogurt"]]),
        meal("Dinner", "18:30", [["white-rice"], ["milkfish"], ["squash"]]),
        medicine("Cetirizine", "5 mg/5 mL", "5 mL", ["20:00"], { timing: "any" }),
        medicine("Salbutamol inhaler", "100 mcg", "2 puffs", [], { asNeeded: true, timing: "any", note: "Only for wheezing. Tell an adult." }),
      ],
    },
  };
}
