"use client";

import { useEffect, useState, useTransition } from "react";
import { removeOwnFood, saveRoutine } from "@/app/actions";
import { FOODS, type Food } from "@/lib/foods";
import { clock } from "@/lib/format";
import { MEDICINE_NAMES } from "@/lib/medicines";
import type { Mode } from "@/lib/mode";
import {
  allergyHits, busiestDay, DAY_NAMES, dietOf, FEEDING_LABEL, foodOf, itemDetail, itemTitle, MEALS, nutrition, TIMINGS,
  type Feeding, type Item, type MealItem, type MedicineItem, type Routine,
} from "@/lib/routine";
import { KindIcon } from "./art";
import { FoodForm } from "./food-form";

const MEAL_TIMES = { Breakfast: "07:00", Lunch: "12:00", Dinner: "18:30", Snack: "15:00" };
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
const round = (n: number) => Math.round(n).toLocaleString("en-US");

function Field({ label, hint, className = "", children }: { label: string; hint?: string; className?: string; children: React.ReactNode }) {
  return (
    <label className={`block ${className}`}>
      <span className="label">{label}</span>
      {children}
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}

function Days({ days, onChange }: { days: number[]; onChange: (days: number[]) => void }) {
  return (
    <fieldset>
      <legend className="label">Days</legend>
      <div className="flex flex-wrap gap-2">
        {DAY_NAMES.map((name, d) => (
          <button key={name} type="button" aria-pressed={days.includes(d)}
            className={`btn btn-small !min-w-14 !px-2 ${days.includes(d) ? "btn-primary" : ""}`}
            onClick={() => onChange(days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort())}>
            {name}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function Dates({ item, update }: { item: Item; update: (patch: Partial<Item>) => void }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Start date"><input className="field" type="date" value={item.start} onChange={(e) => update({ start: e.target.value })} /></Field>
      <Field label="End date" hint="Leave empty if it continues."><input className="field" type="date" value={item.end} onChange={(e) => update({ end: e.target.value })} /></Field>
    </div>
  );
}

type Own = { mode: Mode; foods: Food[]; onNew: (food: Food) => void; onRemoved: (id: string) => void };

function FoodPicker({ allergies, chosen, own, onAdd }: { allergies: string[]; chosen: string[]; own: Own; onAdd: (food: Food) => void }) {
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState("");
  const term = query.trim().toLowerCase();
  const found = term
    ? [...own.foods, ...FOODS].filter((f) => !chosen.includes(f.id) && `${f.name} ${f.group}`.toLowerCase().includes(term)).slice(0, 8)
    : [];
  return (
    <div>
      <Field label="Add a food"><input className="field" type="search" value={query} onChange={(e) => { setQuery(e.target.value); setNotice(""); }} placeholder="Search rice, fish, banana" /></Field>
      {term && (
        <ul className="mt-2 grid gap-2">
          {found.map((food) => {
            const hit = allergyHits(food, allergies);
            return (
              <li key={food.id} className="flex gap-2">
                <button type="button" className="btn btn-small min-w-0 flex-1 !justify-between !rounded-2xl !text-left" disabled={!!hit.length}
                  onClick={() => { onAdd(food); setQuery(""); }}>
                  <span>{food.name}<span className="block font-normal text-muted">{food.portion}, {food.calories} kcal{food.own && ", our food"}</span></span>
                  {hit.length ? <span className="chip chip-alert">⚠ Allergy</span> : <span aria-hidden="true">＋</span>}
                </button>
                {food.own && (
                  <button type="button" className="btn btn-small !px-3" aria-label={`Take ${food.name} off our foods`}
                    onClick={async () => { if ((await removeOwnFood(own.mode, food.id)).ok) own.onRemoved(food.id); }}>✕</button>
                )}
              </li>
            );
          })}
          {!found.length && <li className="text-small text-muted">No food found. Try another word.</li>}
        </ul>
      )}
      <FoodForm mode={own.mode} onAdded={(food) => {
        own.onNew(food);
        const hit = allergyHits(food, allergies);
        if (!hit.length) onAdd(food);
        setNotice(hit.length ? `${food.name} was saved, but not added here: the patient is allergic to ${hit.join(", ")}.` : `${food.name} was saved and added to this meal.`);
      }} />
      {notice && <p role="status" className="notice mt-2 text-small">{notice}</p>}
    </div>
  );
}

function MealFields({ item, allergies, own, update }: { item: MealItem; allergies: string[]; own: Own; update: (patch: Partial<MealItem>) => void }) {
  const total = nutrition(item.foods);
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Meal">
          <select className="field" value={item.meal} onChange={(e) => update({ meal: e.target.value as MealItem["meal"] })}>
            {MEALS.map((m) => <option key={m}>{m}</option>)}
          </select>
        </Field>
        <Field label="Time"><input className="field" type="time" value={item.time} onChange={(e) => update({ time: e.target.value })} /></Field>
      </div>
      <FoodPicker allergies={allergies} chosen={item.foods.map((f) => f.foodId)} own={own}
        onAdd={(food) => update({ foods: [...item.foods, { foodId: food.id, servings: 1, ...(food.own ? { custom: food } : {}) }] })} />
      {!!item.foods.length && (
        <ul className="grid gap-2">
          {item.foods.map((entry, i) => {
            const food = foodOf(entry);
            return (
              <li key={entry.foodId} className="flex flex-wrap items-center gap-3 rounded-2xl bg-mint-tint p-3">
                <span className="min-w-40 flex-1 leading-tight">
                  <span className="block font-extrabold">{food?.name}</span>
                  <span className="text-small text-muted">1 portion is {food?.portion}</span>
                </span>
                <label className="flex items-center gap-2 text-small font-bold">
                  Portions
                  <input className="field !w-20" type="number" min={0.25} max={10} step={0.25} value={entry.servings}
                    onChange={(e) => update({ foods: item.foods.map((f, j) => (j === i ? { ...f, servings: Number(e.target.value) } : f)) })} />
                </label>
                <button type="button" className="btn btn-small" aria-label={`Remove ${food?.name}`}
                  onClick={() => update({ foods: item.foods.filter((_, j) => j !== i) })}>Remove</button>
              </li>
            );
          })}
        </ul>
      )}
      {!!item.foods.length && (
        <p className="text-small text-muted">
          About {round(total.calories)} kcal, {round(total.sugarG)} g sugar, {round(total.sodiumMg)} mg sodium.
        </p>
      )}
    </>
  );
}

function MedicineFields({ item, medicineAllergies, update }: { item: MedicineItem; medicineAllergies: string; update: (patch: Partial<MedicineItem>) => void }) {
  const warn = item.name.trim().length > 2 && medicineAllergies.toLowerCase().includes(item.name.trim().toLowerCase().split(" ")[0]);
  const other = item.alternative ?? { name: "", strength: "", amount: "" };
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Medicine"><input className="field" list="medicine-names" value={item.name} maxLength={80} onChange={(e) => update({ name: e.target.value })} /></Field>
        <Field label="Strength"><input className="field" value={item.strength} maxLength={40} placeholder="500 mg" onChange={(e) => update({ strength: e.target.value })} /></Field>
        <Field label="How much"><input className="field" value={item.amount} maxLength={60} placeholder="1 tablet" onChange={(e) => update({ amount: e.target.value })} /></Field>
      </div>
      {warn && <p role="alert" className="notice notice-error">⚠ This patient has a recorded allergy: {medicineAllergies}.</p>}

      <label className="flex min-h-11 items-center gap-3 font-bold">
        <input type="checkbox" className="h-6 w-6 accent-berry" checked={item.asNeeded}
          onChange={(e) => update({ asNeeded: e.target.checked, times: e.target.checked ? [] : ["08:00"] })} />
        Only when needed
      </label>
      {!item.asNeeded && (
        <fieldset>
          <legend className="label">Times</legend>
          <div className="flex flex-wrap items-center gap-2">
            {item.times.map((time, i) => (
              <span key={i} className="flex items-center gap-1">
                <input className="field !w-40" type="time" aria-label={`Time ${i + 1}`} value={time}
                  onChange={(e) => update({ times: item.times.map((t, j) => (j === i ? e.target.value : t)) })} />
                {item.times.length > 1 && (
                  <button type="button" className="btn btn-small !px-3" aria-label={`Remove time ${i + 1}`}
                    onClick={() => update({ times: item.times.filter((_, j) => j !== i) })}>✕</button>
                )}
              </span>
            ))}
            <button type="button" className="btn btn-small" onClick={() => update({ times: [...item.times, "20:00"] })}>＋ Add a time</button>
          </div>
        </fieldset>
      )}
      <Field label="With food">
        <select className="field" value={item.timing} onChange={(e) => update({ timing: e.target.value as MedicineItem["timing"] })}>
          {Object.entries(TIMINGS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </Field>
      <fieldset className="rounded-2xl bg-lilac-tint p-4">
        <legend className="label">Approved alternative if unavailable</legend>
        <p className="mb-3 text-small text-muted">The patient is only ever shown what you enter here.</p>
        <div className="grid gap-4 sm:grid-cols-3">
          {(["name", "strength", "amount"] as const).map((key) => (
            <Field key={key} label={key === "name" ? "Alternative" : key === "strength" ? "Its strength" : "How much of it"}>
              <input className="field" list={key === "name" ? "medicine-names" : undefined} value={other[key]}
                onChange={(e) => update({ alternative: { ...other, [key]: e.target.value } })} />
            </Field>
          ))}
        </div>
      </fieldset>
    </>
  );
}

export function RoutineBuilder({ mode, patientId, foodAllergies, medicineAllergies, start, startRevision, unpublished, today, prescriber, ownFoods }: {
  mode: Mode; patientId: string; foodAllergies: string[]; medicineAllergies: string;
  start: Routine; startRevision: number; unpublished: boolean; today: string; prescriber: string; ownFoods: Food[];
}) {
  const [foods, setFoods] = useState(ownFoods);
  const own: Own = { mode, foods, onNew: (food) => setFoods((f) => [...f, food]), onRemoved: (id) => setFoods((f) => f.filter((x) => x.id !== id)) };
  const [routine, setRoutine] = useState<Routine>(() =>
    start.prescribedBy || start.items.length ? start : { ...start, prescribedBy: prescriber, prescribedOn: prescriber ? today : "" });
  const [revision, setRevision] = useState(startRevision);
  const [dirty, setDirty] = useState(false);
  const [waiting, setWaiting] = useState(unpublished);
  const [open, setOpen] = useState<string>("");
  const [notice, setNotice] = useState<{ error?: string; message?: string }>({});
  const [pending, run] = useTransition();

  // Leaving with unsaved changes asks first.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [dirty]);

  const change = (next: Routine) => { setRoutine(next); setDirty(true); setNotice({}); };
  const update = (id: string, patch: Partial<Item>) =>
    change({ ...routine, items: routine.items.map((i) => (i.id === id ? ({ ...i, ...patch } as Item) : i)) });

  const add = (kind: Item["kind"]) => {
    const id = crypto.randomUUID();
    const common = { id, days: ALL_DAYS, start: today, end: "", note: "" };
    const meal = MEALS.find((m) => !routine.items.some((i) => i.kind === "meal" && i.meal === m)) ?? "Snack";
    const item: Item = kind === "meal"
      ? { ...common, kind, meal, time: MEAL_TIMES[meal], foods: [] }
      : { ...common, kind, name: "", strength: "", amount: "", times: ["08:00"], asNeeded: false, timing: "after", alternative: null };
    change({ ...routine, items: [...routine.items, item] });
    setOpen(id);
  };

  const save = (publish: boolean) =>
    run(async () => {
      const result = await saveRoutine(mode, patientId, revision, routine, publish);
      if (!result) return;
      if (!result.ok) return setNotice({ error: result.error });
      setRevision(result.revision);
      setDirty(false);
      setWaiting(!publish);
      setNotice({ message: publish ? "Published. The patient and caregivers see it now." : "Draft saved. The patient doesn’t see it yet." });
    });

  const total = busiestDay(routine);
  const meters = [
    { label: "Calories", value: total.calories, target: routine.targets.calories, unit: "kcal", key: "calories" as const },
    { label: "Sugar", value: total.sugarG, target: routine.targets.sugarG, unit: "g", key: "sugarG" as const },
    { label: "Sodium", value: total.sodiumMg, target: routine.targets.sodiumMg, unit: "mg", key: "sodiumMg" as const },
  ];
  const firstTime = (i: Item) => (i.kind === "meal" ? i.time : (i.times[0] ?? "99"));
  // Keep the order still while something is being edited, so the open card doesn't jump.
  const items = open ? routine.items : [...routine.items].sort((a, b) => firstTime(a).localeCompare(firstTime(b)));

  return (
    <div className="grid items-start gap-5 pb-24 lg:grid-cols-[minmax(0,1fr)_21rem] lg:pb-0">
      <datalist id="medicine-names">{MEDICINE_NAMES.map((n) => <option key={n} value={n} />)}</datalist>

      <div className="grid gap-4">
        {!items.length && <p className="card card-tint">Start by adding the medicines and meals from the prescription.</p>}
        {items.map((item) => {
          const shown = open === item.id;
          const title = itemTitle(item) || (item.kind === "meal" ? "New meal" : "New medicine");
          return (
            <section key={item.id} aria-label={title} className={`card card-${item.kind} !p-4 sm:!p-5`}>
              <div className="flex flex-wrap items-center gap-4">
                <KindIcon glyph={item.kind === "meal" ? item.meal : "medicine"} />
                <div className="min-w-40 flex-1 leading-tight">
                  <p className="text-small font-extrabold text-muted">
                    {item.kind === "meal" ? clock(item.time) : item.asNeeded ? "When needed" : item.times.map(clock).join(", ")}
                  </p>
                  <h3>{title}</h3>
                  <p className="text-small text-muted">{item.kind === "meal" && !item.foods.length ? "No food yet" : itemDetail(item)}</p>
                </div>
                <button type="button" className="btn btn-small" aria-expanded={shown} aria-label={`${shown ? "Close" : "Edit"} ${title}`}
                  onClick={() => setOpen(shown ? "" : item.id)}>{shown ? "Close" : "Edit"}</button>
              </div>
              {shown && (
                <div className="mt-5 grid gap-4 border-t border-line pt-5">
                  {item.kind === "meal"
                    ? <MealFields item={item} allergies={foodAllergies} own={own} update={(patch) => update(item.id, patch)} />
                    : <MedicineFields item={item} medicineAllergies={medicineAllergies} update={(patch) => update(item.id, patch)} />}
                  <Days days={item.days} onChange={(days) => update(item.id, { days })} />
                  <Dates item={item} update={(patch) => update(item.id, patch)} />
                  <Field label="Note for the patient"><input className="field" value={item.note} maxLength={200} onChange={(e) => update(item.id, { note: e.target.value })} /></Field>
                  <button type="button" className="btn btn-small justify-self-start"
                    onClick={() => { change({ ...routine, items: routine.items.filter((i) => i.id !== item.id) }); setOpen(""); }}>
                    Remove from routine
                  </button>
                </div>
              )}
            </section>
          );
        })}
        <div className="flex flex-wrap gap-3">
          <button type="button" className="btn" onClick={() => add("medicine")}>＋ Add medicine</button>
          <button type="button" className="btn" disabled={!dietOf(routine).feeding.includes("oral")} onClick={() => add("meal")}>＋ Add meal</button>
        </div>
      </div>

      <div className="grid gap-4 lg:sticky lg:top-6">
        <section className="card" aria-labelledby="totals-title">
          <h2 id="totals-title" className="mb-1 flex items-center gap-3"><KindIcon glyph="Lunch" size={34} />Daily nutrition</h2>
          <p className="mb-3 text-small text-muted">The fullest day of the week, against the targets. Approximate.</p>
          <dl className="grid gap-3">
            {meters.map((m) => {
              const over = !!m.target && m.value > m.target;
              return (
                <div key={m.label}>
                  <dt className="flex items-center justify-between gap-2 font-extrabold">
                    {m.label}
                    {over && <span className="chip chip-alert">⚠ Over</span>}
                  </dt>
                  <dd>
                    <span className="text-small text-muted">{round(m.value)}{m.target ? ` of ${round(m.target)}` : ""} {m.unit}</span>
                    {!!m.target && (
                      <span aria-hidden="true" className="mt-1 block h-3 overflow-hidden rounded-full bg-tint">
                        <span className={`block h-full rounded-full ${over ? "bg-amber" : "bg-leaf"}`} style={{ width: `${Math.min(100, (m.value / m.target) * 100)}%` }} />
                      </span>
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
          {total.partial && <p className="mt-3 text-small text-muted">Some foods have no sugar or sodium figure listed.</p>}
        </section>

        <section className="card grid gap-4" aria-labelledby="diet-title">
          <h2 id="diet-title" className="flex items-center gap-3"><KindIcon glyph="Lunch" size={34} />Diet and feeding</h2>
          <Field label="Prescribed diet" hint="Like Low salt or Diabetic.">
            <input className="field" value={routine.diet ?? ""} maxLength={80} onChange={(e) => change({ ...routine, diet: e.target.value })} />
          </Field>
          <Field label="Restrictions" hint="Separate with commas, like Soft food, No added sugar.">
            <input className="field" value={(routine.restrictions ?? []).join(", ")} onChange={(e) => change({ ...routine, restrictions: e.target.value.split(/,\s*/) })} />
          </Field>
          <fieldset>
            <legend className="label">Feeding method</legend>
            <div className="grid gap-2">
              {(Object.keys(FEEDING_LABEL) as Feeding[]).map((f) => (
                <label key={f} className="flex min-h-11 items-center gap-3 font-bold">
                  <input type="checkbox" className="h-6 w-6 accent-berry" checked={dietOf(routine).feeding.includes(f)}
                    onChange={(e) => change({ ...routine, feeding: e.target.checked ? [...dietOf(routine).feeding, f] : dietOf(routine).feeding.filter((x) => x !== f) })} />
                  {FEEDING_LABEL[f]}
                </label>
              ))}
            </div>
          </fieldset>
        </section>

        <details className="card">
          <summary className="btn btn-small w-full">Prescription and targets</summary>
          <div className="grid gap-4 pt-5">
            <Field label="Prescribed by"><input className="field" value={routine.prescribedBy} maxLength={120} onChange={(e) => change({ ...routine, prescribedBy: e.target.value })} /></Field>
            <Field label="Prescription date"><input className="field" type="date" value={routine.prescribedOn} onChange={(e) => change({ ...routine, prescribedOn: e.target.value })} /></Field>
            {meters.map((m) => (
              <Field key={m.key} label={`${m.label} target (${m.unit} a day)`}>
                <input className="field" type="number" min={0} inputMode="numeric" value={routine.targets[m.key] ?? ""}
                  onChange={(e) => change({ ...routine, targets: { ...routine.targets, [m.key]: e.target.value === "" ? null : Number(e.target.value) } })} />
              </Field>
            ))}
            <Field label="Notes for the patient"><textarea className="field" rows={3} value={routine.notes} maxLength={600} onChange={(e) => change({ ...routine, notes: e.target.value })} /></Field>
          </div>
        </details>

        {/* Stays in reach on a phone, above the menu. */}
        <div className={`fixed inset-x-3 bottom-28 z-10 gap-2 rounded-3xl border border-line bg-white p-3 shadow-lg lg:static lg:grid lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none ${dirty || waiting || notice.error || notice.message ? "grid" : "hidden"}`}>
          {notice.error && <p role="alert" className="notice notice-error">{notice.error}</p>}
          {notice.message && <p role="status" className="notice notice-ok">✓ {notice.message}</p>}
          <div className="flex gap-2 lg:flex-col">
            <button type="button" className="btn btn-primary flex-1" disabled={pending || (!dirty && !waiting)} onClick={() => save(true)}>
              {pending ? "Saving" : "Publish"}
            </button>
            <button type="button" className="btn flex-1" disabled={pending || !dirty} onClick={() => save(false)}>Save draft</button>
          </div>
        </div>
      </div>
    </div>
  );
}
