"use client";

import { useState, useTransition } from "react";
import { reportUnavailable, takeBackReport } from "@/app/actions";
import type { Mode } from "@/lib/mode";
import type { Alternative, MealFood } from "@/lib/routines";

/** "Not available": pick a swap that fits, use the approved medicine, or just tell the care team. */
export function Unavailable({ mode, patientId, itemId, time, name, foods, alternative, usingAlternative, reported }: {
  mode: Mode; patientId: string; itemId: string; time: string; name: string;
  /** The foods of a meal, or null for a medicine. */
  foods: MealFood[] | null;
  alternative: Alternative | null;
  usingAlternative: boolean;
  reported: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const food = foods?.find((f) => f.foodId === picked);

  const send = (foodId: string, choice: string | null) =>
    start(async () => {
      const result = await reportUnavailable(mode, patientId, itemId, time, foodId, choice);
      setError(result?.error ?? "");
      if (result?.ok) { setOpen(false); setPicked(""); }
    });
  const undo = (foodId: string) =>
    start(async () => setError((await takeBackReport(mode, patientId, itemId, time, foodId))?.error ?? ""));

  // What has already been said about this item.
  const said = foods
    ? foods.filter((f) => f.reported).map((f) => ({
        key: f.foodId,
        text: f.swap ? `${f.swap.name} instead of ${f.name}. Your care team was told.` : `Your care team was told ${f.name} isn’t available.`,
      }))
    : reported
      ? [{
          key: "",
          text: usingAlternative
            ? "Using the approved alternative today. Your care team was told."
            : "Your care team was told. Check with them before changing this medicine.",
        }]
      : [];

  return (
    <div className="contents">
      <button type="button" className="btn btn-small" aria-expanded={open} aria-label={`Not available: ${name}`}
        onClick={() => { setOpen(!open); setPicked(""); setError(""); }}>
        {open ? "Close" : "Not available"}
      </button>

      {!!said.length && (
        <ul className="order-last grid w-full gap-2">
          {said.map((s) => (
            <li key={s.key} className="notice notice-error flex flex-wrap items-center justify-between gap-2 text-small">
              <span>⚠ {s.text}</span>
              <button type="button" className="btn btn-small" disabled={pending} onClick={() => undo(s.key)}>I found it</button>
            </li>
          ))}
        </ul>
      )}
      {error && <p role="alert" className="notice notice-error order-last w-full text-small">{error}</p>}

      {open && (
        <div className="order-last grid w-full gap-3 rounded-2xl bg-tint p-4" role="group" aria-label={`${name} is not available`}>
          {foods && !food && (
            <>
              <p className="font-extrabold">Which one can’t you get?</p>
              <div className="flex flex-wrap gap-2">
                {foods.map((f) => (
                  <button key={f.foodId} type="button" className="btn btn-small" onClick={() => setPicked(f.foodId)}>{f.name}</button>
                ))}
              </div>
            </>
          )}
          {food && (
            <>
              <p className="font-extrabold">{food.options.length ? `Instead of ${food.name}, you can have:` : `No swap for ${food.name} fits today’s targets.`}</p>
              {food.options.map((o) => (
                <button key={o.foodId} type="button" className="btn btn-small !justify-between !rounded-2xl !text-left" disabled={pending} onClick={() => send(food.foodId, o.foodId)}>
                  <span>{o.name}<span className="block font-normal text-muted">{o.portion}</span></span>
                  <span className="chip chip-meal">Choose</span>
                </button>
              ))}
              <button type="button" className="btn btn-small" disabled={pending} onClick={() => send(food.foodId, null)}>Just tell my care team</button>
            </>
          )}
          {!foods && alternative && (
            <>
              <p className="font-extrabold">Your care team approved this instead:</p>
              <p>{alternative.name} {alternative.strength}, {alternative.amount}</p>
              <button type="button" className="btn btn-primary" disabled={pending} onClick={() => send("", "alternative")}>Use this instead</button>
              <button type="button" className="btn btn-small" disabled={pending} onClick={() => send("", null)}>I can’t get that either</button>
            </>
          )}
          {!foods && !alternative && (
            <>
              <p className="font-extrabold">Check with your care team before changing this medicine.</p>
              <p className="text-small">No alternative has been approved for it.</p>
              <button type="button" className="btn btn-primary" disabled={pending} onClick={() => send("", null)}>Tell my care team</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
