import Link from "next/link";
import { clock, dateTime, shortDay } from "@/lib/format";
import { HOLD_KINDS, type Ticket } from "@/lib/meals";
import { path, type Mode } from "@/lib/mode";
import { FEEDING_LABEL } from "@/lib/routine";
import { KindIcon } from "./art";
import { HoldThread, MealActions } from "./meal-actions";

/** One meal for one patient. Everything needed to get the right tray to the right person, and nothing else. */
export function TicketCard({ mode, ticket: t, who }: { mode: Mode; ticket: Ticket; who: "nurse" | "kitchen" }) {
  const name = `${t.meal} for ${t.name}`;
  const blocked = !!t.hold || t.conflicts.length > 0;
  return (
    <article className="card card-meal grid gap-3 !p-4 sm:!p-5" aria-label={name}>
      <header className="flex items-start gap-3">
        <KindIcon glyph={(t.meal as "Lunch") ?? "Lunch"} />
        <div className="min-w-0 flex-1">
          <p className="font-extrabold text-muted">{clock(t.time)} · {shortDay(t.date)}</p>
          <h3 className="text-lead">
            {who === "nurse" ? <Link href={path(mode, `/patients/${t.patientId}`)}>{t.name}</Link> : t.name}
          </h3>
          <p className="text-small text-muted">{t.ward}, room {t.room} · {t.meal}</p>
        </div>
      </header>

      <ul className="flex flex-wrap gap-2" aria-label="Allergies and diet">
        {t.allergies.length ? t.allergies.map((a) => <li key={a} className="chip chip-alert">⚠ Allergy: {a}</li>) : <li className="chip">No food allergies recorded</li>}
        {t.diet && <li className="chip chip-meal">{t.diet}</li>}
        {t.restrictions.map((r) => <li key={r} className="chip">{r}</li>)}
        <li className="chip">{t.feeding.map((f) => FEEDING_LABEL[f]).join(" + ")}</li>
      </ul>

      <ul className="grid gap-1 rounded-2xl bg-mint-tint p-3">
        {t.foods.map((f) => (
          <li key={f.name}><strong>{f.name}</strong>{f.servings !== 1 && ` × ${f.servings}`} <span className="text-small text-muted">{f.portion}</span></li>
        ))}
      </ul>
      {t.note && <p className="text-small">{t.note}</p>}

      {!!t.conflicts.length && <p role="alert" className="notice notice-error">⚠ Do not serve. Allergic to: {t.conflicts.join(", ")}. The plan has to change.</p>}
      {t.changed && <p role="alert" className="notice notice-error">⚠ Changed: check again.</p>}
      {t.hold && <HoldThread mode={mode} meal={name} canRelease={who === "nurse"} hold={{ ...t.hold, label: HOLD_KINDS[t.hold.kind] }} />}

      <p className="flex flex-wrap gap-2 text-small">
        {t.ready ? <span className="chip chip-meal">✓ Tray ready ({t.ready})</span> : <span className="chip">Tray not ready</span>}
        {t.checked && <span className="chip chip-meal">✓ Checked ({t.checked})</span>}
        {t.hold && <span className="text-muted">Reported {dateTime(t.hold.at)}</span>}
      </p>
      <MealActions mode={mode} who={who} name={name} meal={{ patientId: t.patientId, itemId: t.itemId, date: t.date, print: t.print }}
        ready={!!t.ready} checked={!!t.checked} blocked={blocked} />
    </article>
  );
}
