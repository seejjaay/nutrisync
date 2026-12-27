import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RoutineBuilder } from "@/components/routine-builder";
import { Allergies, PageHead } from "@/components/ui";
import { manilaDate } from "@/lib/age";
import { CLINICAL } from "@/lib/rules";
import { dateTime } from "@/lib/format";
import { path } from "@/lib/mode";
import { listFoods } from "@/lib/own-foods";
import { getPatient } from "@/lib/people";
import { getEditor } from "@/lib/routines";
import { pageMode, requireViewer } from "@/lib/session";

export const metadata: Metadata = { title: "Routine builder" };

export default async function BuilderPage({ params }: PageProps<"/[mode]/patients/[id]/routine">) {
  const mode = await pageMode(params);
  const viewer = await requireViewer(mode, CLINICAL);
  const { id } = await params;
  const patient = await getPatient(viewer, id);
  const editor = patient && (await getEditor(viewer, id));
  if (!patient || !editor) notFound();

  return (
    <>
      <PageHead
        title={`${patient.name}’s routine`}
        sub={editor.published
          ? `Published by ${editor.published.publishedBy}, ${dateTime(editor.published.publishedAt)}`
          : "Not published yet. The patient sees nothing until you publish."}
        back={<Link href={path(mode, `/patients/${patient.id}`)}>‹ {patient.name}</Link>}
      />
      <div className="mb-5"><Allergies food={patient.foodAllergies} medicine={patient.medicineAllergies} /></div>
      <RoutineBuilder
        mode={mode}
        patientId={patient.id}
        foodAllergies={patient.foodAllergies}
        medicineAllergies={patient.medicineAllergies}
        start={editor.routine}
        startRevision={editor.revision}
        unpublished={editor.unpublished}
        today={manilaDate()}
        prescriber={viewer.role === "doctor" ? viewer.name : ""}
        ownFoods={await listFoods(viewer)}
      />
    </>
  );
}
