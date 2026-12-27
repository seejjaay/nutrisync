import type { Metadata } from "next";
import { KindIcon } from "@/components/art";
import Link from "next/link";
import { notFound } from "next/navigation";
import { addVitals, saveVitalPlan, vitalSeen } from "@/app/actions";
import { ActionButton } from "@/components/action-button";
import { ActionForm } from "@/components/forms";
import { PageHead } from "@/components/ui";
import { VitalCharts } from "@/components/vital-charts";
import { dateTime } from "@/lib/format";
import { path } from "@/lib/mode";
import { getPatient } from "@/lib/people";
import { CLINICAL } from "@/lib/rules";
import { pageMode, requireViewer } from "@/lib/session";
import { EVERY, VITALS, type VitalKey } from "@/lib/vital-signs";
import { getVitals } from "@/lib/vitals";

export const metadata: Metadata = { title: "Vital signs" };
const keys = Object.keys(VITALS) as VitalKey[];

export default async function VitalsPage({ params }: PageProps<"/[mode]/patients/[id]/vitals">) {
  const mode = await pageMode(params);
  const viewer = await requireViewer(mode, CLINICAL);
  const { id } = await params;
  const [patient, chart] = await Promise.all([getPatient(viewer, id), getVitals(viewer, id)]);
  if (!patient || !chart) notFound();
  const records = viewer.role !== "dietitian";
  const every = EVERY.find(([m]) => m === chart.plan?.everyMinutes)?.[1];
  const limits = chart.plan?.limits ?? {};
  const limited = keys.filter((k) => limits[k]);

  return (
    <>
      <PageHead title={`${patient.name}: vital signs`} sub={every ? `Measure ${every.toLowerCase()}` : "No check schedule set"}
        back={<Link href={path(mode, `/patients/${id}`)}>‹ {patient.name}</Link>} />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="grid gap-5">
          {records && (
            <section className="card" aria-labelledby="record-title">
              <h2 id="record-title" className="mb-3 flex items-center gap-3"><KindIcon glyph="vitals" size={34} />Record now</h2>
              <ActionForm action={addVitals.bind(null, mode, id)} submit="Save reading">
                <div className="grid gap-3 sm:grid-cols-2">
                  {keys.map((k) => (
                    <label key={k}><span className="label">{VITALS[k].label} <span className="font-normal text-muted">({VITALS[k].unit})</span></span>
                      <input className="field" type="number" step="0.1" name={k} inputMode="decimal" />
                    </label>
                  ))}
                </div>
              </ActionForm>
            </section>
          )}
          <section className="card" aria-labelledby="limits-title">
            <h2 id="limits-title" className="mb-2 flex items-center gap-3"><KindIcon glyph="vitals" size={34} />Limits and schedule</h2>
            {limited.length ? (
              <ul className="mb-3 grid gap-1">
                {limited.map((k) => <li key={k}><strong>{VITALS[k].label}:</strong> {limits[k]!.min !== undefined && `not below ${limits[k]!.min}`}{limits[k]!.min !== undefined && limits[k]!.max !== undefined && ", "}{limits[k]!.max !== undefined && `not above ${limits[k]!.max}`} {VITALS[k].unit}</li>)}
              </ul>
            ) : <p className="mb-3 text-muted">No limits set. The app has none of its own, so nothing raises an alert until the care team types them.</p>}
            {chart.plan && <p className="mb-3 text-small text-muted">Set by {chart.plan.setBy}</p>}
            {records && (
              <details>
                <summary className="btn btn-small">Set limits and schedule</summary>
                <div className="pt-4">
                  <ActionForm action={saveVitalPlan.bind(null, mode, id)} submit="Save limits">
                    <label><span className="label">How often to measure</span>
                      <select className="field" name="every" defaultValue={chart.plan?.everyMinutes ?? ""}>
                        <option value="">No schedule</option>
                        {EVERY.map(([m, l]) => <option key={m} value={m}>{l}</option>)}
                      </select>
                    </label>
                    {keys.map((k) => (
                      <fieldset key={k} className="grid grid-cols-2 gap-2">
                        <legend className="label">{VITALS[k].label} ({VITALS[k].unit})</legend>
                        <input className="field" type="number" step="0.1" name={`${k}-min`} aria-label={`${VITALS[k].label} lowest`} placeholder="Lowest" defaultValue={limits[k]?.min ?? ""} />
                        <input className="field" type="number" step="0.1" name={`${k}-max`} aria-label={`${VITALS[k].label} highest`} placeholder="Highest" defaultValue={limits[k]?.max ?? ""} />
                      </fieldset>
                    ))}
                  </ActionForm>
                </div>
              </details>
            )}
          </section>
        </div>

        <div className="grid gap-5">
        <section className="card" aria-labelledby="trends-title">
          <h2 id="trends-title" className="mb-3 flex items-center gap-3"><KindIcon glyph="vitals" size={34} />Trends</h2>
          <VitalCharts rows={chart.rows} limits={limits} />
        </section>
        <section className="card" aria-labelledby="history-title">
          <h2 id="history-title" className="mb-3 flex items-center gap-3"><KindIcon glyph="vitals" size={34} />Readings</h2>
          {!chart.rows.length && <p className="text-muted">Nothing recorded yet.</p>}
          <ul className="grid gap-3">
            {chart.rows.map((r) => (
              <li key={r.id} className={`rounded-2xl p-3 ${r.breaches.length ? "bg-amber-tint" : "bg-canvas"}`}>
                <p className="text-small text-muted">{dateTime(r.at)}, {r.by}</p>
                <p>{keys.filter((k) => r.readings[k] !== undefined).map((k) => `${VITALS[k].label} ${r.readings[k]} ${VITALS[k].unit}`).join(" · ")}</p>
                {r.breaches.map((b) => <p key={b.key} className="font-extrabold text-amber">⚠ {b.label} {b.value} is {b.side} the limit of {b.limit}</p>)}
                {!!r.breaches.length && (r.seenBy
                  ? <p className="text-small text-muted">Seen by {r.seenBy}</p>
                  : records && <ActionButton action={vitalSeen.bind(null, mode, r.id)} label="✓ Mark as seen" className="btn btn-small" />)}
              </li>
            ))}
          </ul>
        </section>
        </div>
      </div>
    </>
  );
}
