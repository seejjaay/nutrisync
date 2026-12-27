import type { Metadata } from "next";
import { KindIcon } from "@/components/art";
import Link from "next/link";
import { notFound } from "next/navigation";
import { addFluid, feedGiven, orderFeed, stopFeed, strikeEntry } from "@/app/actions";
import { ActionButton } from "@/components/action-button";
import { ActionForm } from "@/components/forms";
import { PageHead } from "@/components/ui";
import { CATEGORIES, CATEGORY_LABEL, getFeeding, ROUTE_LABEL } from "@/lib/feeding";
import { manilaDate } from "@/lib/age";
import { clock, dateTime, shortDay } from "@/lib/format";
import { path } from "@/lib/mode";
import { getPatient } from "@/lib/people";
import { dietOf, FEEDING_LABEL } from "@/lib/routine";
import { getPublished } from "@/lib/routines";
import { CLINICAL } from "@/lib/rules";
import { pageMode, requireViewer } from "@/lib/session";

export const metadata: Metadata = { title: "Feeding and fluids" };

export default async function FeedingPage({ params }: PageProps<"/[mode]/patients/[id]/feeding">) {
  const mode = await pageMode(params);
  const viewer = await requireViewer(mode, CLINICAL);
  const { id } = await params;
  const [patient, chart, published] = await Promise.all([getPatient(viewer, id), getFeeding(viewer, id), getPublished(viewer, id)]);
  if (!patient || !chart) notFound();
  const methods = published ? dietOf(published.routine).feeding : [];
  const routes = methods.filter((m): m is "tube" | "iv" => m !== "oral");
  const records = viewer.role !== "dietitian";
  const today = manilaDate();

  return (
    <>
      <PageHead title={`${patient.name}: feeding and fluids`}
        sub={methods.length ? `Fed: ${methods.map((m) => FEEDING_LABEL[m]).join(" + ")}` : "No plan published yet"}
        back={<Link href={path(mode, `/patients/${id}`)}>‹ {patient.name}</Link>} />

      <div className="mb-5 grid gap-4 sm:grid-cols-2">
        {([["Today", chart.today], ["Last 24 hours", chart.last24]] as const).map(([label, total]) => (
          <section key={label} className="card" aria-label={label}>
            <p className="text-muted">{label}</p>
            <p className="text-card font-extrabold">In {total.in.toLocaleString("en-US")} mL · Out {total.out.toLocaleString("en-US")} mL</p>
          </section>
        ))}
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <section className="card" aria-labelledby="feeds-title">
          <h2 id="feeds-title" className="mb-3 flex items-center gap-3"><KindIcon glyph="feed" size={34} />Tube and IV feeding</h2>
          {!chart.orders.length && <p className="text-muted">No feeds ordered.</p>}
          <ul className="grid gap-4">
            {chart.orders.map((o) => (
              <li key={o.id} className="grid gap-2 rounded-2xl bg-lilac-tint p-4">
                <p><span className="chip chip-medicine">{ROUTE_LABEL[o.route]}</span></p>
                <p className="font-extrabold">{o.product}, {o.amountMl} mL{o.rate && ` at ${o.rate}`}</p>
                <p>Every day at {o.times.map(clock).join(", ")}</p>
                <p className="text-small text-muted">Ordered by {o.orderedBy}{o.note && `. ${o.note}`}</p>
                <ul className="grid gap-2">
                  {o.slots.map(({ date, time, given }) => {
                    return (
                      <li key={`${date}-${time}`} className="rounded-xl bg-white p-3">
                        {date !== today && <p className="text-small font-bold text-muted">{shortDay(date)}</p>}
                        {given ? (
                          <p className="font-bold">✓ {clock(time)}: {given.amountMl} mL given ({given.by})</p>
                        ) : records ? (
                          <ActionForm action={feedGiven.bind(null, mode, o.id, date, time)} submit={`Record ${clock(time)} feed`}>
                            <label><span className="label">{clock(time)}: mL actually given</span>
                              <input className="field" type="number" name="amount" min={0} max={5000} defaultValue={o.amountMl} required />
                            </label>
                          </ActionForm>
                        ) : <p>{clock(time)}: not yet given</p>}
                      </li>
                    );
                  })}
                </ul>
                <ActionButton action={stopFeed.bind(null, mode, o.id)} label="Stop this feed" className="btn btn-small" />
              </li>
            ))}
          </ul>
          {routes.length ? (
            <details className="mt-4 border-t border-line pt-4">
              <summary className="btn btn-small">＋ Order a feed</summary>
              <div className="pt-4">
                <ActionForm action={orderFeed.bind(null, mode, id)} submit="Order">
                  <label><span className="label">Route</span>
                    <select className="field" name="route">{routes.map((r) => <option key={r} value={r}>{ROUTE_LABEL[r]}</option>)}</select>
                  </label>
                  <label><span className="label">Feed or solution</span><input className="field" name="product" maxLength={120} required autoComplete="off" /></label>
                  <label><span className="label">Amount each time (mL)</span><input className="field" type="number" name="amount" min={1} max={5000} required /></label>
                  <label><span className="label">Rate</span><input className="field" name="rate" maxLength={60} placeholder="100 mL/hr" autoComplete="off" /></label>
                  <fieldset className="grid gap-2">
                    <legend className="label">Times</legend>
                    {[1, 2, 3, 4].map((n) => <input key={n} className="field" type="time" name="time" aria-label={`Feed time ${n}`} required={n === 1} />)}
                  </fieldset>
                  <label><span className="label">Note</span><input className="field" name="note" maxLength={200} autoComplete="off" /></label>
                </ActionForm>
              </div>
            </details>
          ) : <p className="mt-4 text-small text-muted">To order one, add Tube or IV to the feeding method on the plan.</p>}
        </section>

        <section className="card" aria-labelledby="io-title">
          <h2 id="io-title" className="mb-3 flex items-center gap-3"><KindIcon glyph="feed" size={34} />Intake and output</h2>
          {records && (
            <ActionForm action={addFluid.bind(null, mode, id)} submit="Record">
              <label><span className="label">What</span>
                <select className="field" name="what">
                  <optgroup label="In">{CATEGORIES.in.map((c) => <option key={c} value={`in:${c}`}>{CATEGORY_LABEL[c]} (in)</option>)}</optgroup>
                  <optgroup label="Out">{CATEGORIES.out.map((c) => <option key={c} value={`out:${c}`}>{CATEGORY_LABEL[c]} (out)</option>)}</optgroup>
                </select>
              </label>
              <label><span className="label">Amount (mL)</span><input className="field" type="number" name="amount" min={1} max={5000} required /></label>
            </ActionForm>
          )}
          <h3 className="mb-2 mt-5">Last 24 hours</h3>
          {!chart.entries.length && <p className="text-muted">Nothing recorded yet.</p>}
          <ul className="grid gap-2">
            {chart.entries.map((e) => (
              <li key={e.id} className={`rounded-xl p-3 ${e.struck ? "bg-amber-tint" : "bg-canvas"}`}>
                <p className={e.struck ? "line-through" : ""}><strong>{e.direction === "in" ? "In" : "Out"}</strong> · {CATEGORY_LABEL[e.category]} · {e.amountMl} mL</p>
                <p className="text-small text-muted">{dateTime(e.at)}, {e.by}</p>
                {e.struck ? <p className="text-small font-bold text-amber">⚠ Struck out by {e.struckBy}: {e.struck}</p> : records && (
                  <details>
                    <summary className="btn btn-small mt-2">Strike out</summary>
                    <div className="pt-3">
                      <ActionForm action={strikeEntry.bind(null, mode, e.id)} submit="Strike out entry">
                        <label><span className="label">Why is it wrong?</span><input className="field" name="reason" maxLength={200} required autoComplete="off" /></label>
                      </ActionForm>
                    </div>
                  </details>
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
