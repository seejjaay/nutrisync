import type { Metadata } from "next";
import Link from "next/link";
import { KindIcon, Plate } from "@/components/art";
import { ReferralCard } from "@/components/referral-card";
import { SeenButton } from "@/components/seen-button";
import { PageHead } from "@/components/ui";
import { questionAnswered, vitalSeen } from "@/app/actions";
import { ActionButton } from "@/components/action-button";
import { HoldThread } from "@/components/meal-actions";
import { Filtered } from "@/components/filtered";
import { listAlerts } from "@/lib/alerts";
import { listConsultations } from "@/lib/consults";
import { listEscalations } from "@/lib/escalations";
import { HOLD_KINDS, listHolds } from "@/lib/meals";
import { openVitalAlerts } from "@/lib/vitals";
import { CLINICAL } from "@/lib/rules";
import { clock, dateTime, firstName, shortDay } from "@/lib/format";
import { path } from "@/lib/mode";
import { listReferrals } from "@/lib/referrals";
import { pageMode, requireViewer } from "@/lib/session";

export const metadata: Metadata = { title: "Alerts" };

export default async function AlertsPage({ params }: PageProps<"/[mode]/alerts">) {
  const mode = await pageMode(params);
  const viewer = await requireViewer(mode, CLINICAL);
  const [{ reports, missed }, referrals, holds, breaches, passed, consults] = await Promise.all([
    listAlerts(viewer), listReferrals(viewer), listHolds(viewer), openVitalAlerts(viewer), listEscalations(viewer), listConsultations(viewer),
  ]);
  const requests = viewer.role === "dietitian" ? consults.filter((c) => c.status === "requested") : [];
  const urgent = breaches.length + passed.length + requests.length;
  const notes = referrals.filter((r) => r.newNote);

  return (
    <>
      <PageHead title="Alerts" sub="What couldn’t be had, and what hasn’t been marked since yesterday" />
      <Filtered tabs={[
        { key: "questions", label: "Questions", count: passed.length },
        { key: "requests", label: "Requests", count: requests.length },
        { key: "held", label: "Held meals", count: holds.length },
        { key: "referrals", label: "Referrals", count: notes.length },
        { key: "unavailable", label: "Not available", count: reports.length },
        { key: "unmarked", label: "Not marked", count: missed.length },
      ]}>
      {!!breaches.length && (
        <section className="mb-6" aria-labelledby="vital-alerts-title">
          <h2 id="vital-alerts-title" className="mb-3">Vital signs over the limit</h2>
          <ul className="grid gap-3 lg:grid-cols-2">
            {breaches.map((a) => (
              <li key={a.id} className="card card-vital flex items-start gap-3 !p-4">
                <KindIcon glyph="vitals" />
                <div className="grid min-w-0 flex-1 gap-2">
                <p className="card-title font-extrabold"><Link href={path(mode, `/patients/${a.patientId}/vitals`)}>{a.patient}</Link></p>
                {a.breaches.map((b) => <p key={b.key} className="font-bold text-amber">⚠ {b.label} {b.value} is {b.side} the limit of {b.limit}</p>)}
                <p className="text-small text-muted">{a.by}, {dateTime(a.at)}</p>
                {viewer.role !== "dietitian" && <ActionButton action={vitalSeen.bind(null, mode, a.id)} label="✓ Mark as seen" className="btn btn-small justify-self-start" />}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!!passed.length && (
        <section data-part="questions" className="mb-6" aria-labelledby="passed-title">
          <h2 id="passed-title" className="mb-3">Questions passed to you</h2>
          <ul className="grid gap-3 lg:grid-cols-2">
            {passed.map((e) => (
              <li key={e.id} className="card grid gap-2 !p-4">
                <p className="font-extrabold"><Link href={path(mode, `/messages/g_${e.patientId}`)}>{e.patient}’s care group</Link></p>
                <p>“{e.body}”</p>
                <p className="text-small text-muted">From {e.from}, passed on by {e.by}, {dateTime(e.at)}</p>
                <ActionButton action={questionAnswered.bind(null, mode, e.id)} label="✓ Mark as answered" className="btn btn-small" />
              </li>
            ))}
          </ul>
        </section>
      )}
      {!!requests.length && (
        <section data-part="requests" className="mb-6" aria-labelledby="requests-title">
          <h2 id="requests-title" className="mb-3">Consultation requests</h2>
          <ul className="grid gap-3 lg:grid-cols-2">
            {requests.map((c) => (
              <li key={c.id}><Link href={path(mode, "/consultations")} className="card card-link !p-4"><strong>{c.patient}</strong>: {c.topic}<span className="block text-small text-muted">{c.question}</span></Link></li>
            ))}
          </ul>
        </section>
      )}
      {!!holds.length && (
        <section data-part="held" className="mb-6" aria-labelledby="holds-title">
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
        <section data-part="referrals" className="mb-6" aria-labelledby="notes-title">
          <h2 id="notes-title" className="mb-3">Referral notes</h2>
          <ul className="grid gap-3 lg:grid-cols-2">{notes.map((r) => <li key={r.id}><ReferralCard mode={mode} referral={r} /></li>)}</ul>
        </section>
      )}
      {!reports.length && !missed.length && !holds.length && !urgent ? (
        <section className="card py-8 text-center">
          <Plate className="mx-auto w-full max-w-xs" />
          <h2 className="mt-4">All caught up</h2>
          <p className="mt-2 text-muted">Nothing needs your attention right now.</p>
        </section>
      ) : (
        <div className="columns grid items-start gap-6">
          <section data-part="unavailable" aria-label="Not available">
            <h2 className="mb-3">Not available</h2>
            {!reports.length && <p className="card card-tint">No new reports.</p>}
            <ul className="grid gap-3">
              {reports.map((r) => (
                <li key={r.id} className={`card ${r.medicine ? "card-medicine" : "card-meal"} flex items-start gap-3 !p-4 sm:!p-5`}>
                  <KindIcon glyph={r.medicine ? "medicine" : "Lunch"} size={44} />
                  <div className="grid min-w-0 flex-1 gap-3">
                  <div>
                    <p className="card-title font-extrabold"><Link href={path(mode, `/patients/${r.patientId}`)}>{r.patient}</Link></p>
                    <p>{r.wanted} wasn’t available.</p>
                    <p className={r.instead ? "" : "font-bold text-amber"}>
                      {r.instead ? `Switched to ${r.instead}.` : `⚠ No replacement. Please contact ${firstName(r.patient)}.`}
                    </p>
                    <p className="text-small text-muted">{r.by}, {dateTime(r.at)}</p>
                  </div>
                  <SeenButton mode={mode} reportId={r.id} about={`${r.wanted} for ${r.patient}`} />
                  </div>
                </li>
              ))}
            </ul>
          </section>
          <section data-part="unmarked" aria-label="Not marked">
            <h2 className="mb-3">Not marked</h2>
            {!missed.length && <p className="card card-tint">Everything due so far has been marked.</p>}
            <ul className="grid gap-3">
              {missed.map((m) => (
                <li key={`${m.patientId}-${m.date}-${m.time}-${m.title}`}>
                  <Link href={path(mode, `/patients/${m.patientId}`)} className={`card card-link ${m.kind === "medicine" ? "card-medicine" : "card-meal"} flex items-center gap-4 !p-4`}>
                    <KindIcon glyph={m.kind === "medicine" ? "medicine" : (m.title as "Lunch")} size={44} />
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="card-title block font-extrabold">{m.patient}</span>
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
      </Filtered>
    </>
  );
}
