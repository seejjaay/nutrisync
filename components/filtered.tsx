"use client";

import { useId, useState } from "react";

/**
 * Buttons that narrow a long screen to one kind of thing. Parts are marked data-part; anything
 * unmarked, such as an urgent reading, always stays.
 */
export function Filtered({ tabs, children }: { tabs: { key: string; label: string; count: number }[]; children: React.ReactNode }) {
  const id = useId();
  const [choice, setChoice] = useState("all");
  const waiting = tabs.filter((t) => t.count > 0);
  // When the last of a kind is dealt with, fall back to everything.
  const show = waiting.some((t) => t.key === choice) ? choice : "all";

  return (
    <div className="filtered" data-show={show} data-board={id}>
      {waiting.length > 1 && (
        <div className="segmented mb-5" role="group" aria-label="Show">
          {[{ key: "all", label: "All", count: 0 }, ...waiting].map((t) => (
            <button key={t.key} type="button" aria-pressed={show === t.key} onClick={() => setChoice(t.key)}>
              {t.label}{t.count > 0 && ` ${t.count}`}
            </button>
          ))}
        </div>
      )}
      {show !== "all" && <style>{`[data-board="${id}"] [data-part]:not([data-part="${show}"]){display:none}`}</style>}
      {children}
    </div>
  );
}
