"use client";

import { useState, useTransition } from "react";
import { addOwnFood } from "@/app/actions";
import { ALLERGENS, GROUPS } from "@/lib/food-input";
import type { Food } from "@/lib/foods";
import type { Mode } from "@/lib/mode";

const EMPTY = { name: "", group: "Protein", portion: "", calories: "", sugarG: "", sodiumMg: "", ingredients: "" };

/** Adds a dish of the clinic's own to the food list. Not a <form>: it sits inside the plan builder. */
export function FoodForm({ mode, onAdded }: { mode: Mode; onAdded: (food: Food) => void }) {
  const [values, setValues] = useState(EMPTY);
  const [allergens, setAllergens] = useState<string[]>([]);
  const [none, setNone] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const set = (key: keyof typeof EMPTY) => (e: { target: { value: string } }) => setValues({ ...values, [key]: e.target.value });
  const text = (key: keyof typeof EMPTY, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label><span className="label">{label}</span><input className="field" value={values[key]} onChange={set(key)} autoComplete="off" {...props} /></label>
  );

  const save = () =>
    start(async () => {
      const result = await addOwnFood(mode, { ...values, allergens, none });
      setError(result.error ?? "");
      if (!result.food) return;
      onAdded(result.food);
      setValues(EMPTY);
      setAllergens([]);
      setNone(false);
    });

  return (
    <details className="mt-2">
      <summary className="btn btn-small">＋ Add a food that isn’t listed</summary>
      <div className="mt-3 grid gap-3 rounded-2xl bg-tint p-4" role="group" aria-label="New food">
        {text("name", "Name of the food", { maxLength: 80, placeholder: "Chicken tinola" })}
        <div className="grid gap-3 sm:grid-cols-2">
          <label><span className="label">Food group</span>
            <select className="field" value={values.group} onChange={set("group")}>{GROUPS.map((g) => <option key={g}>{g}</option>)}</select>
          </label>
          {text("portion", "One portion is", { maxLength: 60, placeholder: "1 bowl" })}
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {text("calories", "Calories (kcal)", { type: "number", min: 0, inputMode: "numeric" })}
          {text("sugarG", "Sugar (g)", { type: "number", min: 0, step: "0.1", inputMode: "decimal" })}
          {text("sodiumMg", "Sodium (mg)", { type: "number", min: 0, inputMode: "numeric" })}
        </div>
        <p className="text-small text-muted">Leave sugar or sodium empty if you don’t know it. Don’t guess.</p>
        <fieldset>
          <legend className="label">Allergens in it</legend>
          <div className="flex flex-wrap gap-x-4">
            {ALLERGENS.map((a) => (
              <label key={a} className="flex min-h-11 items-center gap-2">
                <input type="checkbox" className="h-5 w-5 accent-berry" checked={allergens.includes(a)}
                  onChange={(e) => { setNone(false); setAllergens(e.target.checked ? [...allergens, a] : allergens.filter((x) => x !== a)); }} />
                {a}
              </label>
            ))}
            <label className="flex min-h-11 items-center gap-2 font-bold">
              <input type="checkbox" className="h-5 w-5 accent-berry" checked={none} onChange={(e) => { setNone(e.target.checked); setAllergens([]); }} />
              None of these
            </label>
          </div>
        </fieldset>
        {text("ingredients", "Main ingredients, separated by commas", { maxLength: 300, placeholder: "chicken, green papaya, fish sauce" })}
        {error && <p role="alert" className="notice notice-error">{error}</p>}
        <button type="button" className="btn btn-primary justify-self-start" disabled={pending} onClick={save}>{pending ? "Saving" : "Save to our foods"}</button>
      </div>
    </details>
  );
}
