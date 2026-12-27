import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { addCaregiver, addToCareTeam, createLink } from "@/app/actions";
import { ActionForm, LinkButton } from "@/components/forms";
import { Allergies, Avatar, PageHead } from "@/components/ui";
import { path } from "@/lib/mode";
import { getPatient, listStaff } from "@/lib/people";
import { ROLE_LABEL } from "@/lib/rules";
import { pageMode, requireViewer } from "@/lib/session";
import type { Person } from "@/lib/types";

export const metadata: Metadata = { title: "Patient" };

export default async function PatientPage({ params }: PageProps<"/[mode]/patients/[id]">) {
  const mode = await pageMode(params);
  const viewer = await requireViewer(mode, ["doctor", "nurse"]);
  const { id } = await params;
  const patient = await getPatient(viewer, id);
  if (!patient) notFound();
  const others = (await listStaff(viewer)).filter((s) => !patient.careTeam.some((t) => t.id === s.id));

  const access = (p: Person) =>
    mode === "real" && !p.email ? (
      <p className="text-small text-muted">No email, so no sign-in of their own.</p>
    ) : (
      <LinkButton action={createLink.bind(null, mode, p.id)} name={p.name} label={p.hasPassword ? "Reset password link" : "Sign-in link"} />
    );

  return (
    <>
      <PageHead title={patient.name} sub={`${patient.age} years old`} back={<Link href={path(mode, "/patients")}>‹ All patients</Link>} />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="grid gap-5">
          <section className="card" aria-labelledby="allergy-title">
            <h2 id="allergy-title" className="mb-3">Allergies</h2>
            <Allergies food={patient.foodAllergies} medicine={patient.medicineAllergies} />
          </section>

          <section className="card" aria-labelledby="access-title">
            <h2 id="access-title" className="mb-2">{patient.name}&apos;s sign-in</h2>
            <p className="mb-3 text-muted">They can view the routine and mark it done. They can&apos;t change it.</p>
            {access({ id: patient.id, name: patient.name, role: "patient", email: patient.email, hasPassword: patient.hasPassword })}
          </section>
        </div>

        <div className="grid gap-5">
          <section className="card" aria-labelledby="carer-title">
            <h2 id="carer-title" className="mb-3">Caregivers</h2>
            {!patient.caregivers.length && <p className="text-muted">No caregiver yet. Add a trusted family member.</p>}
            <ul className="grid gap-4">
              {patient.caregivers.map((c) => (
                <li key={c.id} className="grid gap-2">
                  <span className="flex items-center gap-3 leading-tight">
                    <Avatar name={c.name} />
                    <span><span className="block font-extrabold">{c.name}</span><span className="text-small text-muted">{c.relation}</span></span>
                  </span>
                  {access(c)}
                </li>
              ))}
            </ul>
            <details className="mt-4 border-t border-line pt-4">
              <summary className="btn btn-small">＋ Add a caregiver</summary>
              <div className="pt-4">
                <ActionForm action={addCaregiver.bind(null, mode, patient.id)} submit="Save caregiver">
                  <label><span className="label">Full name</span><input className="field" name="name" autoComplete="off" required maxLength={120} /></label>
                  <label><span className="label">Relation to {patient.name}</span><input className="field" name="relation" autoComplete="off" required maxLength={40} placeholder="Daughter" /></label>
                  <label><span className="label">Email</span><input className="field" type="email" name="email" autoComplete="off" required={mode === "real"} /></label>
                </ActionForm>
              </div>
            </details>
          </section>

          <section className="card" aria-labelledby="team-title">
            <h2 id="team-title" className="mb-3">Care team</h2>
            <ul className="grid gap-3">
              {patient.careTeam.map((s) => (
                <li key={s.id} className="flex items-center gap-3 leading-tight">
                  <Avatar name={s.name} />
                  <span><span className="block font-extrabold">{s.name}</span><span className="text-small text-muted">{ROLE_LABEL[s.role]}</span></span>
                </li>
              ))}
            </ul>
            {!!others.length && (
              <details className="mt-4 border-t border-line pt-4">
                <summary className="btn btn-small">＋ Add to care team</summary>
                <div className="pt-4">
                  <ActionForm action={addToCareTeam.bind(null, mode, patient.id)} submit="Add">
                    <label>
                      <span className="label">Doctor or nurse</span>
                      <select className="field" name="staffId" required defaultValue="">
                        <option value="" disabled>Choose a person</option>
                        {others.map((s) => <option key={s.id} value={s.id}>{s.name} ({ROLE_LABEL[s.role]})</option>)}
                      </select>
                    </label>
                  </ActionForm>
                </div>
              </details>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
