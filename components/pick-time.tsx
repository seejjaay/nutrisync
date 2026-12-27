"use client";

import { useState, useTransition } from "react";
import { pickTime } from "@/app/actions";
import type { Mode } from "@/lib/mode";

export function PickTime({ mode, id, version, times }: { mode: Mode; id: string; version: number; times: { value: string; label: string }[] }) {
  const [chosen, setChosen] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return (
    <div className="grid gap-3">
      <fieldset className="grid gap-2">
        <legend className="label">Choose a time</legend>
        {times.map((t) => (
          <label key={t.value} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl border-2 px-4 py-2 font-extrabold ${chosen === t.value ? "border-berry bg-tint" : "border-line bg-white"}`}>
            <input type="radio" name="time" className="h-5 w-5 accent-berry" checked={chosen === t.value} onChange={() => setChosen(t.value)} />
            {t.label}
          </label>
        ))}
      </fieldset>
      {error && <p role="alert" className="notice notice-error">{error}</p>}
      <button type="button" className="btn btn-primary" disabled={!chosen || pending}
        onClick={() => start(async () => setError((await pickTime(mode, id, chosen, version))?.error ?? ""))}>
        {pending ? "Saving" : "Book this time and share"}
      </button>
    </div>
  );
}
