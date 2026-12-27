"use client";

import { useState, useTransition } from "react";
import { markReportSeen } from "@/app/actions";
import type { Mode } from "@/lib/mode";

export function SeenButton({ mode, reportId, about }: { mode: Mode; reportId: number; about: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <div className="grid justify-items-start gap-2">
      <button type="button" className="btn btn-small" disabled={pending} aria-label={`Mark as seen: ${about}`}
        onClick={() => start(async () => setError((await markReportSeen(mode, reportId))?.error ?? ""))}>
        {pending ? "Saving" : "✓ Mark as seen"}
      </button>
      {error && <p role="alert" className="notice notice-error text-small">{error}</p>}
    </div>
  );
}
