import { clock, shortDay } from "@/lib/format";
import type { Count, Progress } from "@/lib/progress";
import { KindIcon } from "./art";

const PLURAL: Record<string, string> = { Breakfast: "breakfasts", Lunch: "lunches", Dinner: "dinners", Snack: "snacks" };
const number = (n: number) => Math.round(n).toLocaleString("en-US");

function Share({ label, count, tone }: { label: string; count: Count; tone: string }) {
  return (
    <div className="card">
      <p className="text-muted">{label}</p>
      <p className="text-title font-extrabold">{count.done}<span className="text-lead text-muted"> of {count.due}</span></p>
      <span aria-hidden="true" className="mt-2 block h-3 overflow-hidden rounded-full bg-tint">
        <span className={`block h-full rounded-full ${tone}`} style={{ width: `${count.due ? (count.done / count.due) * 100 : 0}%` }} />
      </span>
    </div>
  );
}

/** Seven columns on one scale, with the target as a dashed line. */
function Columns({ title, unit, target, values, dates }: { title: string; unit: string; target: number | null; values: number[]; dates: string[] }) {
  const top = Math.max(target ?? 0, ...values) * 1.1 || 1;
  const over = values.filter((v) => target && v > target).length;
  return (
    <figure className="card">
      <figcaption className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3>{title}</h3>
        <span className="text-small text-muted">{target ? `Target ${number(target)} ${unit} a day` : unit}</span>
      </figcaption>
      <div className="relative flex h-32 items-end gap-0.5 border-b border-line">
        {values.map((value, i) => {
          const high = !!target && value > target;
          return (
            <span key={dates[i]} title={`${shortDay(dates[i])}: ${number(value)} ${unit}${high ? ", over target" : ""}`}
              className="flex h-full flex-1 flex-col items-center justify-end">
              {high && <span className="text-small font-extrabold text-amber">⚠</span>}
              <span className={`w-3/5 max-w-6 rounded-t ${high ? "bg-amber" : "bg-leaf"}`} style={{ height: `${(value / top) * 100}%` }} />
            </span>
          );
        })}
        {!!target && <span aria-hidden="true" className="absolute inset-x-0 border-t-2 border-dashed border-muted/60" style={{ bottom: `${(target / top) * 100}%` }} />}
      </div>
      <div aria-hidden="true" className="mt-1 flex gap-0.5 text-center text-small text-muted">
        {dates.map((d, i) => <span key={d} className="flex-1">{i === dates.length - 1 ? "Today" : shortDay(d).slice(0, 3)}</span>)}
      </div>
      {!!over && <p className="mt-2 text-small font-bold text-amber">⚠ Over target on {over} {over === 1 ? "day" : "days"}</p>}
    </figure>
  );
}

export function ProgressView({ progress }: { progress: Progress }) {
  const { days, meals, medicines, byMeal, missed, targets } = progress;
  const dates = days.map((d) => d.date);
  if (!meals.due && !medicines.due) {
    return <p className="card card-tint">Nothing to show yet. Progress appears once meals and medicines on the routine come due.</p>;
  }
  return (
    <div className="grid gap-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <Share label="Meals followed" count={meals} tone="bg-leaf" />
        <Share label="Medicines taken" count={medicines} tone="bg-lilac" />
      </div>

      <section className="card" aria-labelledby="week-title">
        <h2 id="week-title" className="mb-3">Day by day</h2>
        <ul className="grid grid-cols-7 gap-1 text-center">
          {days.map((d, i) => {
            const all = d.due > 0 && d.done === d.due;
            return (
              <li key={d.date} className={`rounded-2xl py-2 ${all ? "bg-mint-tint" : "bg-canvas"}`}>
                <span className="block text-small text-muted">{i === 6 ? "Today" : shortDay(d.date).slice(0, 3)}</span>
                <span className="block font-extrabold">{d.due ? `${d.done}/${d.due}` : "–"}</span>
                <span className="block text-small" aria-hidden="true">{all ? "★" : "\u00a0"}</span>
              </li>
            );
          })}
        </ul>
        {!!byMeal.length && (
          <ul className="mt-4 flex flex-wrap gap-2">
            {byMeal.map((m) => <li key={m.meal} className="chip chip-meal">{m.done} of {m.due} {PLURAL[m.meal]} followed</li>)}
          </ul>
        )}
      </section>

      <section aria-labelledby="nutrition-title">
        <h2 id="nutrition-title">Nutrition from meals marked eaten</h2>
        <p className="mb-3 text-small text-muted">Approximate. Some foods have no sugar figure listed.</p>
        <div className="grid gap-4 lg:grid-cols-3">
          <Columns title="Calories" unit="kcal" target={targets.calories} values={days.map((d) => d.eaten.calories)} dates={dates} />
          <Columns title="Sugar" unit="g" target={targets.sugarG} values={days.map((d) => d.eaten.sugarG)} dates={dates} />
          <Columns title="Sodium" unit="mg" target={targets.sodiumMg} values={days.map((d) => d.eaten.sodiumMg)} dates={dates} />
        </div>
        <details className="mt-3">
          <summary className="btn btn-small">Show as a table</summary>
          <div className="card mt-3 overflow-x-auto !p-4">
            <table className="w-full text-small">
              <thead><tr className="text-left"><th className="py-1">Day</th><th>Calories</th><th>Sugar (g)</th><th>Sodium (mg)</th></tr></thead>
              <tbody>
                {days.map((d) => (
                  <tr key={d.date} className="border-t border-line">
                    <td className="py-1">{shortDay(d.date)}</td>
                    <td>{number(d.eaten.calories)}</td><td>{number(d.eaten.sugarG)}</td><td>{number(d.eaten.sodiumMg)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>

      <section aria-labelledby="missed-title">
        <h2 id="missed-title" className="mb-3">Not marked</h2>
        {!missed.length ? (
          <p className="card card-tint">Everything that came due this week was marked. Nice work.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {missed.map((m) => (
              <li key={`${m.date}-${m.time}-${m.title}`} className={`card ${m.kind === "medicine" ? "card-medicine" : "card-meal"} flex items-center gap-4 !p-4`}>
                <KindIcon glyph={m.kind === "medicine" ? "medicine" : (m.title as "Lunch")} size={44} />
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="card-title block font-extrabold">{m.title}</span>
                  <span className="text-small text-muted">{shortDay(m.date)}, {clock(m.time)}</span>
                </span>
                {m.unavailable && <span className="chip chip-alert">⚠ Not available</span>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
