import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { confirmArrival, markDone, vitalSeen } from "@/app/actions";
import { ActionButton } from "@/components/action-button";
import { KindIcon, Plate } from "@/components/art";
import { AutoRefresh } from "@/components/auto-refresh";
import { Chime } from "@/components/chime";
import { Filtered } from "@/components/filtered";
import { TicketCard } from "@/components/ticket";
import { Avatar, PageHead } from "@/components/ui";
import { wardBoard } from "@/lib/admissions";
import { ROUTE_LABEL, stationFeeds } from "@/lib/feeding";
import { clock } from "@/lib/format";
import { stationMeals } from "@/lib/meals";
import { path } from "@/lib/mode";
import { FEEDING_LABEL } from "@/lib/routine";
import { pageMode, requireViewer } from "@/lib/session";
import { openVitalAlerts, stationChecks } from "@/lib/vitals";

export const metadata: Metadata = { title: "Station" };

export default async function StationPage({ params }: PageProps<"/[mode]/station">) {
  const mode = await pageMode(params);
  const viewer = await requireViewer(mode, ["nurse"]);
  const [board, station, feeds, checks, allAlerts] = await Promise.all([
    wardBoard(viewer), stationMeals(viewer), stationFeeds(viewer), stationChecks(viewer), openVitalAlerts(viewer),
  ]);
  if (!board || !station) redirect(path(mode, "/patients"));
  const held = station.tickets.filter((t) => t.hold).length;
  const here = new Set(board.patients.map((p) => p.id));
  const breaches = allAlerts.filter((a) => here.has(a.patientId));
  // What should make a sound when it first shows up. Not the nurse's own reports and replies.
  const notices = [
    ...board.incoming.map((p) => `in-${p.id}`),
    ...breaches.map((a) => `vital-${a.id}`),
    ...checks.map((c) => `check-${c.patientId}`),
    ...feeds.map((f) => `feed-${f.orderId}-${f.date}-${f.time}`),
    ...station.medicines.map((m) => `med-${m.patientId}-${m.itemId}-${m.date}-${m.time}`),
    ...station.tickets.flatMap((t) => [
      `meal-${t.patientId}-${t.itemId}-${t.date}`,
      ...(t.hold && t.hold.by !== viewer.name ? [`hold-${t.hold.id}`] : []),
      ...(t.hold?.replies.flatMap((r, i) => (r.sender === viewer.name ? [] : [`reply-${t.hold!.id}-${i}`])) ?? []),
    ]),
  ];

  return (
    <>
      <AutoRefresh />
      <PageHead title={`${board.ward.name} station`} sub={`${station.tickets.length} meal${station.tickets.length === 1 ? "" : "s"} due within the hour${held ? `, ${held} on hold` : ""}. Updates by itself.`} action={<Chime notices={notices} />} />

      <Filtered tabs={[
        { key: "meals", label: "Meals", count: station.tickets.length },
        { key: "medicines", label: "Medicines", count: station.medicines.length },
        { key: "feeds", label: "Feeds", count: feeds.length },
        { key: "arriving", label: "Arriving", count: board.incoming.length },
        { key: "checks", label: "Checks", count: checks.length },
      ]}>
      <div className="columns">
      {!!breaches.length && (
        <section aria-labelledby="vitals-title" className="mb-6">
          <h2 id="vitals-title" className="mb-3">Vital signs</h2>
          <ul className="cards grid gap-3">
            {breaches.map((a) => (
              <li key={a.id} className="card card-vital flex items-start gap-3 !p-4">
                <KindIcon glyph="vitals" />
                <div className="grid min-w-0 flex-1 gap-2">
                  <Link href={path(mode, `/patients/${a.patientId}/vitals`)} className="card-title font-extrabold">{a.patient}</Link>
                  {a.breaches.map((b) => <span key={b.key} className="font-bold text-amber">⚠ {b.label} {b.value} is {b.side} the limit of {b.limit}</span>)}
                  <ActionButton action={vitalSeen.bind(null, mode, a.id)} label="✓ Mark as seen" className="btn btn-small justify-self-start" />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!!board.incoming.length && (
        <section data-part="arriving" className="mb-6" aria-labelledby="incoming-title">
          <h2 id="incoming-title" className="mb-3">On the way</h2>
          <ul className="cards grid gap-3">
            {board.incoming.map((p) => (
              <li key={p.id} className="card card-arriving flex items-start gap-3 !p-4">
                <Avatar look="patient" name={p.name} size={52} />
                <div className="grid min-w-0 flex-1 justify-items-start gap-2">
                  <p className="leading-tight">
                    <span className="card-title block font-extrabold">{p.name}</span>
                    <span className="text-small text-muted">Room {p.room}{p.from && `, from ${p.from}`}</span>
                  </p>
                  <ActionButton action={confirmArrival.bind(null, mode, p.id)} label={`✓ Confirm ${p.name.split(" ")[0]} has arrived`} className="btn btn-primary" />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      </div>

      <div className="columns">
        <div>
      <section data-part="meals" aria-labelledby="due-title" className="mb-6">
        <h2 id="due-title" className="mb-3">Meals due</h2>
        {!station.tickets.length ? (
          <div className="card py-8 text-center">
            <Plate className="mx-auto w-full max-w-48" />
            <p className="mt-4 text-muted">Nothing due in the next hour. Meals appear here by themselves.</p>
          </div>
        ) : (
          <ul className="cards grid gap-4">
            {station.tickets.map((t) => <li key={`${t.patientId}-${t.itemId}-${t.date}`}><TicketCard mode={mode} ticket={t} who="nurse" /></li>)}
          </ul>
        )}
      </section>

      {!!(station.noPlan.length || station.noTray.length) && (
        <ul data-part="meals" className="mb-6 grid gap-2">
          {station.noPlan.map((p) => <li key={p.patientId} className="notice notice-error">⚠ {p.name}, room {p.room}: no meal plan yet.</li>)}
          {station.noTray.map((p) => <li key={p.patientId} className="notice notice-error">⚠ {p.name}, room {p.room}: no tray. Fed {p.feeding.map((f) => FEEDING_LABEL[f]).join(" + ")}.</li>)}
        </ul>
      )}

        </div>
        <div>
      {!!station.medicines.length && (
        <section data-part="medicines" aria-labelledby="meds-title" className="mb-6">
          <h2 id="meds-title" className="mb-3">Medicines due</h2>
          <ul className="cards grid gap-3">
            {station.medicines.map((m) => (
              <li key={`${m.patientId}-${m.itemId}-${m.date}-${m.time}`} className="card card-medicine flex flex-wrap items-center gap-4 !p-4">
                <KindIcon glyph="medicine" />
                <span className="min-w-40 flex-1 leading-tight">
                  <span className="card-title block font-extrabold">{m.name}, room {m.room}</span>
                  <span className="block">{clock(m.time)} · {m.title}</span>
                  <span className="text-small text-muted">{m.detail}</span>
                </span>
                <ActionButton action={markDone.bind(null, mode, m.patientId, m.itemId, m.time, m.date)} label={`✓ Given to ${m.name.split(" ")[0]}`} className="btn btn-primary" />
              </li>
            ))}
          </ul>
        </section>
      )}

      {!!feeds.length && (
        <section data-part="feeds" aria-labelledby="feeds-title" className="mb-6">
          <h2 id="feeds-title" className="mb-3">Tube and IV feeds due</h2>
          <ul className="cards grid gap-3">
            {feeds.map((f) => (
              <li key={`${f.orderId}-${f.date}-${f.time}`} className="card card-medicine flex items-start gap-3 !p-4">
                <KindIcon glyph="feed" />
                <div className="min-w-0 flex-1">
                  <p className="card-title font-extrabold">{f.name}, room {f.room}</p>
                  <p><span className="chip chip-medicine">{ROUTE_LABEL[f.route]}</span></p>
                  <p className="my-2">{clock(f.time)} · {f.product}, {f.amountMl} mL{f.rate && ` at ${f.rate}`}</p>
                  <Link href={path(mode, `/patients/${f.patientId}/feeding`)} className="btn btn-small">Record this feed</Link>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!!checks.length && (
        <section data-part="checks" aria-labelledby="checks-title" className="mb-6">
          <h2 id="checks-title" className="mb-3">Vital signs to check</h2>
          <ul className="cards grid gap-3">
            {checks.map((c) => (
              <li key={c.patientId} className="card card-vital flex items-center gap-3 !p-4">
                <KindIcon glyph="vitals" />
                <div>
                  <Link href={path(mode, `/patients/${c.patientId}/vitals`)} className="card-title font-extrabold">{c.name}, room {c.room}</Link>
                  <span className="block">⏰ Vital signs check is due</span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

        </div>
      </div>

      <section data-part="ward" aria-labelledby="ward-title">
        <h2 id="ward-title" className="mb-3">Patients in this ward</h2>
        {!board.patients.length ? <p className="card card-tint">No patients in this ward yet.</p> : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {board.patients.map((p) => (
              <li key={p.id}>
                <Link href={path(mode, `/patients/${p.id}`)} className="card card-link flex items-center gap-3 !p-4">
                  <Avatar look="patient" name={p.name} />
                  <span className="leading-tight">
                    <span className="block font-extrabold">{p.name}</span>
                    <span className="text-small text-muted">Room {p.room}</span>
                    {p.leavingFor && <span className="chip chip-alert mt-1">Moving to {p.leavingFor}</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      </Filtered>
    </>
  );
}
