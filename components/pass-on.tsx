"use client";

import { useState, useTransition } from "react";
import { passQuestion } from "@/app/actions";
import type { Mode } from "@/lib/mode";

/** Sends one message from the care group to the doctor or dietitian who should answer it. */
export function PassOn({ mode, messageId, targets }: { mode: Mode; messageId: number; targets: { id: string; name: string }[] }) {
  const [sent, setSent] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return (
    <details className="mt-1" onToggle={(e) => { if (e.currentTarget.open) e.currentTarget.scrollIntoView({ block: "nearest" }); }}>
      <summary className="inline-flex min-h-11 items-center text-small font-extrabold text-berry underline">Pass on</summary>
      <div className="flex flex-wrap gap-2">
        {targets.map((t) => (
          <button key={t.id} type="button" className="btn btn-small" disabled={pending}
            onClick={() => start(async () => {
              const result = await passQuestion(mode, messageId, t.id);
              setError(result?.error ?? "");
              if (result?.ok) setSent(t.name);
            })}>
            To {t.name}
          </button>
        ))}
      </div>
      {sent && <p role="status" className="text-small font-bold">✓ Passed to {sent}</p>}
      {error && <p role="alert" className="text-small text-amber">{error}</p>}
    </details>
  );
}
