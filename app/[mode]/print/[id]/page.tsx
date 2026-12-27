import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/print-button";
import { RoutineTable } from "@/components/routine-table";
import { Logo } from "@/components/ui";
import { dateTime } from "@/lib/format";
import { path } from "@/lib/mode";
import { getPatient } from "@/lib/people";
import { getPublished } from "@/lib/routines";
import { isStaff } from "@/lib/rules";
import { pageMode, requireViewer } from "@/lib/session";

export const metadata: Metadata = { title: "Printed routine" };

/** One clean sheet of the published routine. No messages, nothing that can be edited. */
export default async function PrintPage({ params }: PageProps<"/[mode]/print/[id]">) {
  const mode = await pageMode(params);
  const viewer = await requireViewer(mode);
  const { id } = await params;
  const patient = await getPatient(viewer, id);
  if (!patient) notFound();
  const published = await getPublished(viewer, id);
  const back = isStaff(viewer.role) ? `/patients/${id}` : "/routine";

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
          <RoutineTable routine={published.routine} />

          <footer className="mt-6 border-t border-line pt-3 text-small text-muted">
            Version {published.version}, published by {published.publishedBy}, {dateTime(published.publishedAt)}.
            Check the app for the latest version.
          </footer>
        </article>
      )}
    </main>
  );
}
