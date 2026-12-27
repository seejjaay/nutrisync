import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/print-button";
import { Logo } from "@/components/ui";
import { manilaDate } from "@/lib/age";
import { clock, dateTime, shortDay } from "@/lib/format";
import { path } from "@/lib/mode";
import { getPatient } from "@/lib/people";
import { DAY_NAMES, itemDetail, itemTitle, type Item } from "@/lib/routine";
import { getPublished } from "@/lib/routines";
import { isStaff } from "@/lib/rules";
import { pageMode, requireViewer } from "@/lib/session";

export const metadata: Metadata = { title: "Printed routine" };

const days = (item: Item) => (item.days.length === 7 ? "Every day" : item.days.map((d) => DAY_NAMES[d]).join(", "));

/** One clean sheet of the published routine. No messages, nothing that can be edited. */
export default async function PrintPage({ params }: PageProps<"/[mode]/print/[id]">) {
  const mode = await pageMode(params);
  const viewer = await requireViewer(mode);
  const { id } = await params;
  const patient = await getPatient(viewer, id);
  if (!patient) notFound();
  const published = await getPublished(viewer, id);
  const back = isStaff(viewer.role) ? `/patients/${id}` : "/routine";

  const today = manilaDate();
  const current = published?.routine.items.filter((i) => !i.end || i.end >= today) ?? [];
  const rows = current
    .flatMap((item): { time: string; item: Item }[] =>
      item.kind === "meal" ? [{ time: item.time, item }] : item.asNeeded ? [] : item.times.map((time) => ({ time, item })))
    .sort((a, b) => a.time.localeCompare(b.time));
  const needed = current.filter((i) => i.kind === "medicine" && i.asNeeded);
  const alternatives = current.flatMap((i) => (i.kind === "medicine" && i.alternative ? [{ of: itemTitle(i), ...i.alternative }] : []));

  return (
    <main id="main" className="mx-auto max-w-3xl px-5 py-6">
      <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link href={path(mode, back)} className="btn btn-small">‹ Back</Link>
        {published && <PrintButton />}
      </div>

      {!published ? (
        <p className="card">There is no published routine to print yet.</p>
      ) : (
        <article className="card sheet">
          <header className="mb-4 flex items-start justify-between gap-4 border-b border-line pb-4">
            <div>
              <h1 className="!text-card">{patient.name}</h1>
              <p className="text-muted">{patient.age} years old. Food and medicine routine.</p>
            </div>
            <p className="flex items-center gap-2 font-extrabold"><Logo size={28} />NutriSync</p>
          </header>

          <p className="mb-4">
            <strong>Allergies: </strong>
            {[patient.foodAllergies.length && `food: ${patient.foodAllergies.join(", ")}`, patient.medicineAllergies && `medicine: ${patient.medicineAllergies}`]
              .filter(Boolean).join("; ") || "none recorded"}
          </p>
          {published.routine.notes && <p className="mb-4"><strong>Notes: </strong>{published.routine.notes}</p>}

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

          <footer className="mt-6 border-t border-line pt-3 text-small text-muted">
            Version {published.version}, published by {published.publishedBy}, {dateTime(published.publishedAt)}.
            Check the app for the latest version.
          </footer>
        </article>
      )}
    </main>
  );
}
