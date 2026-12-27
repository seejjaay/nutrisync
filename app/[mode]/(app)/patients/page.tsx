import type { Metadata } from "next";
import Link from "next/link";
import { addPatient } from "@/app/actions";
import { ActionForm } from "@/components/forms";
import { Allergies, Avatar, PageHead } from "@/components/ui";
import { manilaDate } from "@/lib/age";
import { path } from "@/lib/mode";
import { listPatients } from "@/lib/people";
import { pageMode, requireViewer } from "@/lib/session";

export const metadata: Metadata = { title: "Patients" };

export default async function PatientsPage({ params }: PageProps<"/[mode]/patients">) {
  const mode = await pageMode(params);
  const viewer = await requireViewer(mode, ["doctor", "nurse"]);
  const patients = await listPatients(viewer);

  return (
    <>
      <PageHead title="Patients" sub={patients.length === 1 ? "1 person in your care" : `${patients.length} people in your care`} />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        {patients.length ? (
          <ul className="grid gap-3">
            {patients.map((p) => (
              <li key={p.id}>
                <Link href={path(mode, `/patients/${p.id}`)} className="card card-link flex items-center gap-4">
                  <Avatar look={p.age < 18 ? "child" : "patient"} size={64} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-extrabold">{p.name}</span>
                    <span className="mb-2 block text-small text-muted">{p.age} years old</span>
                    <Allergies food={p.foodAllergies} medicine={p.medicineAllergies} />
                  </span>
                  <span aria-hidden="true" className="text-lead text-rose">›</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="card card-tint">No patients yet. Add your first patient to set up their routine.</p>
        )}

        <details className="card" open={!patients.length}>
          <summary className="btn btn-primary w-full">＋ Add a patient</summary>
          <div className="pt-5">
            <ActionForm action={addPatient.bind(null, mode)} submit="Save patient">
              <label><span className="label">Full name</span><input className="field" name="name" autoComplete="off" required maxLength={120} /></label>
              <label><span className="label">Date of birth</span><input className="field" type="date" name="birthDate" min="1901-01-01" max={manilaDate()} required /></label>
              <label>
                <span className="label">Email</span>
                <input className="field" type="email" name="email" autoComplete="off" />
                <span className="hint">Needed for adults to sign in. A child can be followed through a caregiver.</span>
              </label>
              <label>
                <span className="label">Food allergies</span>
                <input className="field" name="foodAllergies" autoComplete="off" />
                <span className="hint">Separate with commas, like peanut, shrimp.</span>
              </label>
              <label><span className="label">Medicine allergies</span><input className="field" name="medicineAllergies" autoComplete="off" maxLength={500} /></label>
            </ActionForm>
          </div>
        </details>
      </div>
    </>
  );
}
