"use client";

import { useState, useTransition } from "react";
import { holdReply, holdRelease, mealNotEaten, mealProblem, mealStep, type FormState } from "@/app/actions";
import type { Hold, MealRef } from "@/lib/meals";
import type { Mode } from "@/lib/mode";

const KINDS = [["wrong", "Wrong food"], ["unavailable", "Not available"], ["condition", "Patient's condition changed"], ["other", "Other"]];

function useRun() {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const run = (action: () => Promise<FormState>, then?: () => void) =>
    start(async () => {
      const result = await action();
      setError(result?.error ?? "");
      if (result?.ok) then?.();
    });
  return { pending, error, run };
}

/** What can be done to one meal: the kitchen readies it, the nurse checks and records it, anyone on staff can stop it. */
export function MealActions({ mode, meal, who, name, ready, checked, blocked }: {
  mode: Mode; meal: MealRef; who: "nurse" | "kitchen"; name: string; ready: boolean; checked: boolean; blocked: boolean;
}) {
  const { pending, error, run } = useRun();
  const [open, setOpen] = useState<"" | "problem" | "skipped">("");
  const [kind, setKind] = useState("wrong");
  const [detail, setDetail] = useState("");
  const toggle = (which: "problem" | "skipped") => { setOpen(open === which ? "" : which); setDetail(""); };

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex flex-wrap">
          <button type="button" className="btn btn-small btn-quiet" aria-expanded={open === "problem"} aria-label={`Report a problem: ${name}`} onClick={() => toggle("problem")} disabled={blocked && who === "kitchen"}>
            Report a problem
          </button>
          {who === "nurse" && (
            <button type="button" className="btn btn-small btn-quiet" aria-expanded={open === "skipped"} aria-label={`Not eaten: ${name}`} onClick={() => toggle("skipped")}>Not eaten</button>
          )}
        </div>
        <div className="ml-auto flex flex-wrap justify-end gap-2">
          {who === "kitchen" ? (
            !ready && (
              <button type="button" className="btn btn-primary" disabled={pending || blocked} aria-label={`Tray ready: ${name}`} onClick={() => run(() => mealStep(mode, "ready", meal))}>
                ✓ Tray ready
              </button>
            )
          ) : (
            <>
              {!checked && (
                <button type="button" className="btn" disabled={pending || blocked} aria-label={`Checked: ${name}`} onClick={() => run(() => mealStep(mode, "checked", meal))}>
                  Checked
                </button>
              )}
              <button type="button" className="btn btn-primary" disabled={pending || blocked} aria-label={`Eaten: ${name}`} onClick={() => run(() => mealStep(mode, "eaten", meal))}>
                ✓ Eaten
              </button>
            </>
          )}
        </div>
      </div>
      {open && (
        <div className="grid gap-3 rounded-2xl bg-tint p-4" role="group" aria-label={open === "problem" ? `Problem with ${name}` : `Why ${name} was not eaten`}>
          {open === "problem" && (
            <label><span className="label">What is wrong?</span>
              <select className="field" value={kind} onChange={(e) => setKind(e.target.value)}>
                {KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
          )}
          <label><span className="label">{open === "problem" ? "Describe it" : "Why?"}</span>
            <input className="field" value={detail} maxLength={open === "problem" ? 400 : 200} onChange={(e) => setDetail(e.target.value)} />
          </label>
          <button type="button" className="btn btn-primary" disabled={pending || !detail.trim()}
            onClick={() => run(() => (open === "problem" ? mealProblem(mode, meal, kind, detail) : mealNotEaten(mode, meal, detail)), () => { setOpen(""); setDetail(""); })}>
            {open === "problem" ? "Hold this meal" : "Save"}
          </button>
        </div>
      )}
      {error && <p role="alert" className="notice notice-error text-small">{error}</p>}
    </div>
  );
}

/** The conversation about a held meal, and the button that releases it. */
export function HoldThread({ mode, hold, meal, canRelease }: {
  mode: Mode; hold: Pick<Hold, "id" | "detail" | "by" | "replies"> & { label: string }; meal: string; canRelease: boolean;
}) {
  const { pending, error, run } = useRun();
  const [text, setText] = useState("");
  return (
    <div className="grid gap-2 rounded-2xl bg-amber-tint p-4 text-amber" role="group" aria-label={`On hold: ${meal}`}>
      <p className="font-extrabold">⚠ On hold: {hold.label}</p>
      <p className="text-ink">{hold.detail} <span className="text-small text-muted">({hold.by})</span></p>
      {!!hold.replies.length && (
        <ul className="grid gap-1 text-ink">
          {hold.replies.map((r, i) => <li key={i} className="rounded-xl bg-white px-3 py-1 text-small"><strong>{r.sender}:</strong> {r.body}</li>)}
        </ul>
      )}
      <form method="post" className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) run(() => holdReply(mode, hold.id, text), () => setText("")); }}>
        <input className="field min-w-0 flex-1" aria-label={`Reply about ${meal}`} placeholder="Reply" maxLength={400} value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn btn-small" disabled={pending || !text.trim()}>Send</button>
      </form>
      {canRelease && <button type="button" className="btn btn-small justify-self-start" disabled={pending} aria-label={`Release: ${meal}`} onClick={() => run(() => holdRelease(mode, hold.id))}>Release the hold</button>}
      {error && <p role="alert" className="text-small">{error}</p>}
    </div>
  );
}
