"use client";

import { useState, useTransition } from "react";
import { markDone, unmarkDone } from "@/app/actions";
import { clock } from "@/lib/format";
import type { Mode } from "@/lib/mode";

export function MarkButton({ mode, patientId, itemId, time, done, label, name }: {
  mode: Mode; patientId: string; itemId: string; time: string; done: boolean; label: string; name: string;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const run = () =>
    start(async () => {
      const result = await (done ? unmarkDone : markDone)(mode, patientId, itemId, time);
      setError(result?.error ?? "");
    });
  return (
    <div className="grid gap-2">
      <button
        type="button"
        className={done ? "btn btn-small" : "btn btn-primary w-full sm:w-auto sm:min-w-44"}
        disabled={pending}
        onClick={run}
        aria-label={done ? `Undo ${name}` : `${label}: ${name} at ${time === "now" ? "this time" : clock(time)}`}
      >
        {pending ? "Saving" : done ? "Undo" : `✓ ${label}`}
      </button>
      {error && <p role="alert" className="notice notice-error text-small">{error}</p>}
    </div>
  );
}
