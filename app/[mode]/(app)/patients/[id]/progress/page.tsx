import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProgressView } from "@/components/progress-view";
import { PageHead } from "@/components/ui";
import { path } from "@/lib/mode";
import { CLINICAL } from "@/lib/rules";
import { getPatient } from "@/lib/people";
import { getProgress } from "@/lib/routines";
import { pageMode, requireViewer } from "@/lib/session";

export const metadata: Metadata = { title: "Patient progress" };

export default async function PatientProgressPage({ params }: PageProps<"/[mode]/patients/[id]/progress">) {
  const mode = await pageMode(params);
  const viewer = await requireViewer(mode, CLINICAL);
  const { id } = await params;
  const patient = await getPatient(viewer, id);
  const progress = patient && (await getProgress(viewer, id));
  if (!patient || !progress) notFound();

  return (
    <>
      <PageHead title={`${patient.name}’s week`} sub="The last seven days"
        back={<Link href={path(mode, `/patients/${patient.id}`)}>‹ {patient.name}</Link>} />
      <ProgressView progress={progress} />
    </>
  );
}
