import type { Metadata } from "next";
import { KindIcon } from "@/components/art";
import Link from "next/link";
import { notFound } from "next/navigation";
import { addLab, strikeLabResult } from "@/app/actions";
import { ActionForm } from "@/components/forms";
import { PageHead } from "@/components/ui";
import { manilaDate } from "@/lib/age";
import { shortDay } from "@/lib/format";
import { getLabs } from "@/lib/labs";
import { path } from "@/lib/mode";
import { getPatient } from "@/lib/people";
import { CLINICAL } from "@/lib/rules";
import { pageMode, requireViewer } from "@/lib/session";

export const metadata: Metadata = { title: "Lab results" };

export default async function LabsPage({ params }: PageProps<"/[mode]/patients/[id]/labs">) {
  const mode = await pageMode(params);
  const viewer = await requireViewer(mode, CLINICAL);
  const { id } = await params;
  const [patient, labs] = await Promise.all([getPatient(viewer, id), getLabs(viewer, id)]);
  if (!patient || !labs) notFound();
  const records = viewer.role !== "dietitian";

  return (
    <>
      <PageHead title={`${patient.name}: lab results`} sub="Kept as written. The app does not interpret them."
        back={<Link href={path(mode, `/patients/${id}`)}>‹ {patient.name}</Link>} />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        {records && (
          <section className="card" aria-labelledby="add-lab-title">
            <h2 id="add-lab-title" className="mb-3 flex items-center gap-3"><KindIcon glyph="lab" size={34} />Add a result</h2>
            <ActionForm action={addLab.bind(null, mode, id)} submit="Save result">
              <label><span className="label">Test</span><input className="field" name="test" maxLength={80} required autoComplete="off" /></label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label><span className="label">Result</span><input className="field" name="result" maxLength={60} required autoComplete="off" /></label>
                <label><span className="label">Unit</span><input className="field" name="unit" maxLength={20} autoComplete="off" /></label>
              </div>
              <label><span className="label">Sample taken on</span><input className="field" type="date" name="takenOn" defaultValue={manilaDate()} max={manilaDate()} required /></label>
              <label><span className="label">Note</span><input className="field" name="note" maxLength={200} autoComplete="off" /></label>
            </ActionForm>
          </section>
        )}
        <section className="card" aria-labelledby="labs-title">
          <h2 id="labs-title" className="mb-3 flex items-center gap-3"><KindIcon glyph="lab" size={34} />Results</h2>
          {!labs.length && <p className="text-muted">No results recorded yet.</p>}
          <ul className="grid gap-3">
            {labs.map((l) => (
              <li key={l.id} className={`rounded-2xl p-3 ${l.struck ? "bg-amber-tint" : "bg-canvas"}`}>
                <p className={l.struck ? "line-through" : ""}><strong>{l.test}:</strong> {l.result} {l.unit}</p>
                {l.note && <p>{l.note}</p>}
                <p className="text-small text-muted">Taken {shortDay(l.takenOn)}, added by {l.by}</p>
                {l.struck ? <p className="text-small font-bold text-amber">⚠ Struck out by {l.struckBy}: {l.struck}</p> : records && (
                  <details>
                    <summary className="btn btn-small mt-2">Strike out</summary>
                    <div className="pt-3">
                      <ActionForm action={strikeLabResult.bind(null, mode, l.id)} submit="Strike out result">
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
