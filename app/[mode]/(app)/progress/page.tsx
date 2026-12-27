import type { Metadata } from "next";
import { ProgressView } from "@/components/progress-view";
import { PatientSwitcher } from "@/components/switcher";
import { PageHead } from "@/components/ui";
import { firstName } from "@/lib/format";
import { listPatients } from "@/lib/people";
import { getProgress } from "@/lib/routines";
import { pageMode, requireViewer } from "@/lib/session";

export const metadata: Metadata = { title: "Progress" };

export default async function ProgressPage({ params, searchParams }: PageProps<"/[mode]/progress">) {
  const mode = await pageMode(params);
  const viewer = await requireViewer(mode, ["patient", "caregiver"]);
  const patients = await listPatients(viewer);
  const { patient: wanted } = await searchParams;
  const patient = patients.find((p) => p.id === wanted) ?? patients[0];
  const progress = patient && (await getProgress(viewer, patient.id));
  if (!patient || !progress) return <p className="card">You aren&apos;t linked to a patient yet. Ask the care team to add you.</p>;
  const caring = viewer.role === "caregiver";

  return (
    <>
      <PageHead title={caring ? `${firstName(patient.name)}’s week` : "Your week"} sub="The last seven days" />
      {caring && <PatientSwitcher mode={mode} page="/progress" patients={patients} chosen={patient.id} />}
      <ProgressView progress={progress} />
    </>
  );
}
