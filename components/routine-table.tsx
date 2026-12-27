import { manilaDate } from "@/lib/age";
import { clock, shortDay } from "@/lib/format";
import { DAY_NAMES, itemDetail, itemTitle, type Item, type Routine } from "@/lib/routine";

const days = (item: Item) => (item.days.length === 7 ? "Every day" : item.days.map((d) => DAY_NAMES[d]).join(", "));

/** A routine as a plain read-only sheet: for printing, and for what a referral shares. */
export function RoutineTable({ routine }: { routine: Routine }) {
  const today = manilaDate();
  const current = routine.items.filter((i) => !i.end || i.end >= today);
  const rows = current
    .flatMap((item): { time: string; item: Item }[] =>
      item.kind === "meal" ? [{ time: item.time, item }] : item.asNeeded ? [] : item.times.map((time) => ({ time, item })))
    .sort((a, b) => a.time.localeCompare(b.time));
  const needed = current.filter((i) => i.kind === "medicine" && i.asNeeded);
  const alternatives = current.flatMap((i) => (i.kind === "medicine" && i.alternative ? [{ of: itemTitle(i), ...i.alternative }] : []));

  return (
    <>
      {routine.notes && <p className="mb-4"><strong>Notes: </strong>{routine.notes}</p>}
      <table className="w-full text-left">
        <thead>
          <tr className="border-b-2 border-ink"><th className="py-1 pr-3">Time</th><th className="pr-3">What</th><th>Days</th></tr>
        </thead>
        <tbody>
          {rows.map(({ time, item }) => (
            <tr key={`${item.id}-${time}`} className="border-b border-line align-top">
              <td className="whitespace-nowrap py-2 pr-3 font-extrabold">{clock(time)}</td>
              <td className="py-2 pr-3">
                <span className="font-extrabold">{itemTitle(item)}</span>
                <span className="block">{itemDetail(item)}</span>
                {item.note && <span className="block text-small text-muted">{item.note}</span>}
              </td>
              <td className="py-2 text-small">{days(item)}{item.end && `, until ${shortDay(item.end)}`}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!!needed.length && (
        <section className="mt-4">
          <h2 className="!text-body">Only when needed</h2>
          <ul>{needed.map((i) => <li key={i.id}><strong>{itemTitle(i)}</strong>, {itemDetail(i)}. {i.note}</li>)}</ul>
        </section>
      )}
      {!!alternatives.length && (
        <section className="mt-4">
          <h2 className="!text-body">Approved if unavailable</h2>
          <ul>{alternatives.map((a) => <li key={a.of}>Instead of <strong>{a.of}</strong>: {a.name} {a.strength}, {a.amount}</li>)}</ul>
          <p className="text-small text-muted">Do not change any other medicine without asking the care team.</p>
        </section>
      )}
    </>
  );
}
