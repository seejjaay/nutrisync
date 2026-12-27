import type { Metadata } from "next";
import Link from "next/link";
import { KindIcon, Plate } from "@/components/art";
import { ReferralCard } from "@/components/referral-card";
import { SeenButton } from "@/components/seen-button";
import { PageHead } from "@/components/ui";
import { HoldThread } from "@/components/meal-actions";
import { listAlerts } from "@/lib/alerts";
import { HOLD_KINDS, listHolds } from "@/lib/meals";
import { CLINICAL } from "@/lib/rules";
import { clock, dateTime, firstName, shortDay } from "@/lib/format";
import { path } from "@/lib/mode";
import { listReferrals } from "@/lib/referrals";
import { pageMode, requireViewer } from "@/lib/session";

export const metadata: Metadata = { title: "Alerts" };

export default async function AlertsPage({ params }: PageProps<"/[mode]/alerts">) {
  const mode = await pageMode(params);
  const viewer = await requireViewer(mode, CLINICAL);
  const [{ reports, missed }, referrals, holds] = await Promise.all([listAlerts(viewer), listReferrals(viewer), listHolds(viewer)]);
  const notes = referrals.filter((r) => r.newNote);

  return (
    <>
      <PageHead title="Alerts" sub="What couldn’t be had, and what hasn’t been marked since yesterday" />
      {!!holds.length && (
        <section className="mb-6" aria-labelledby="holds-title">
          <h2 id="holds-title" className="mb-3">Meals on hold</h2>
          <ul className="grid gap-3 lg:grid-cols-2">
            {holds.map((h) => (
              <li key={h.id} className="grid gap-2">
                <p className="font-extrabold"><Link href={path(mode, `/patients/${h.patientId}`)}>{h.patient}</Link> · {h.meal}, {shortDay(h.date)}</p>
                <HoldThread mode={mode} meal={`${h.meal} for ${h.patient}`} canRelease hold={{ id: h.id, detail: h.detail, by: h.by, replies: h.replies, label: HOLD_KINDS[h.kind] }} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {!!notes.length && (
        <section className="mb-6" aria-labelledby="notes-title">
          <h2 id="notes-title" className="mb-3">Referral notes</h2>
          <ul className="grid gap-3 lg:grid-cols-2">{notes.map((r) => <li key={r.id}><ReferralCard mode={mode} referral={r} /></li>)}</ul>
        </section>
      )}
      {!reports.length && !missed.length && !holds.length ? (
        <section className="card py-8 text-center">
          <Plate className="mx-auto w-full max-w-xs" />
          <h2 className="mt-4">All caught up</h2>
          <p className="mt-2 text-muted">Nothing needs your attention right now.</p>
        </section>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <section aria-label="Not available">
            <h2 className="mb-3">Not available</h2>
            {!reports.length && <p className="card card-tint">No new reports.</p>}
            <ul className="grid gap-3">
              {reports.map((r) => (
                <li key={r.id} className="card grid gap-3 !p-4 sm:!p-5">
                  <div>
                    <p className="font-extrabold"><Link href={path(mode, `/patients/${r.patientId}`)}>{r.patient}</Link></p>
                    <p>{r.wanted} wasn’t available.</p>
                    <p className={r.instead ? "" : "font-bold text-amber"}>
                      {r.instead ? `Switched to ${r.instead}.` : `⚠ No replacement. Please contact ${firstName(r.patient)}.`}
                    </p>
                    <p className="text-small text-muted">{r.by}, {dateTime(r.at)}</p>
                  </div>
                  <SeenButton mode={mode} reportId={r.id} about={`${r.wanted} for ${r.patient}`} />
                </li>
              ))}
            </ul>
          </section>
          <section aria-label="Not marked">
            <h2 className="mb-3">Not marked</h2>
            {!missed.length && <p className="card card-tint">Everything due so far has been marked.</p>}
            <ul className="grid gap-3">
              {missed.map((m) => (
                <li key={`${m.patientId}-${m.date}-${m.time}-${m.title}`}>
                  <Link href={path(mode, `/patients/${m.patientId}`)} className="card card-link flex items-center gap-4 !p-4">
                    <KindIcon glyph={m.kind === "medicine" ? "medicine" : (m.title as "Lunch")} size={44} />
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block font-extrabold">{m.patient}</span>
                      <span className="block">{m.title}</span>
                      <span className="text-small text-muted">{shortDay(m.date)}, {clock(m.time)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </>
  );
}
