"use client";

import { useState, useTransition } from "react";
import type { FormState } from "@/app/actions";

/** A button that does one thing on the server and says if it couldn't. */
export function ActionButton({ action, label, className = "btn" }: {
  action: () => Promise<FormState>; label: string; className?: string;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <div className="grid justify-items-start gap-2">
      <button type="button" className={className} disabled={pending}
        onClick={() => start(async () => setError((await action())?.error ?? ""))}>
        {pending ? "Saving" : label}
      </button>
      {error && <p role="alert" className="notice notice-error text-small">{error}</p>}
    </div>
  );
}
