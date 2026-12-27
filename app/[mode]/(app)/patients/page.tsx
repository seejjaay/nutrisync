import type { Metadata } from "next";
import Link from "next/link";
import { addPatient } from "@/app/actions";
import { ActionForm } from "@/components/forms";
import { ReferralCard } from "@/components/referral-card";
import { Allergies, Avatar, PageHead } from "@/components/ui";
import { manilaDate } from "@/lib/age";
import { CLINICAL } from "@/lib/rules";
import { listAlerts } from "@/lib/alerts";
import { path } from "@/lib/mode";
import { listPatients, wardLabels } from "@/lib/people";
import { listReferrals } from "@/lib/referrals";
import { pageMode, requireViewer } from "@/lib/session";

export const metadata: Metadata = { title: "Patients" };

export default async function PatientsPage({ params }: PageProps<"/[mode]/patients">) {
  const mode = await pageMode(params);
  const viewer = await requireViewer(mode, CLINICAL);
  const [everyone, alerts, referrals] = await Promise.all([listPatients(viewer), listAlerts(viewer), listReferrals(viewer)]);
  const incoming = referrals.filter((r) => r.viewing === "receiver");
  const stays = await wardLabels(viewer);
  const waiting = (id: string) => ({
    reports: alerts.reports.filter((r) => r.patientId === id).length,
    missed: alerts.missed.filter((m) => m.patientId === id).length,
  });
  const weight = (id: string) => waiting(id).reports * 100 + waiting(id).missed;
  const patients = [...everyone].sort((a, b) => weight(b.id) - weight(a.id));

  return (
    <>
      <PageHead title="Patients" sub={patients.length === 1 ? "1 person in your care" : `${patients.length} people in your care`} />
      {!!incoming.length && (
        <section className="mb-6" aria-labelledby="incoming-title">
          <h2 id="incoming-title" className="mb-3">Referred to you</h2>
          <ul className="grid gap-3 lg:grid-cols-2">{incoming.map((r) => <li key={r.id}><ReferralCard mode={mode} referral={r} /></li>)}</ul>
        </section>
      )}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        {patients.length ? (
          <ul className="grid gap-3">
            {patients.map((p) => (
              <li key={p.id}>
                <Link href={path(mode, `/patients/${p.id}`)} className="card card-link flex items-center gap-4">
                  <Avatar look={p.age < 18 ? "child" : "patient"} size={64} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-extrabold">{p.name}</span>
                    <span className="mb-2 block text-small text-muted">{p.age} years old{stays.has(p.id) && ` · ${stays.get(p.id)}`}</span>
                    <Allergies food={p.foodAllergies} medicine={p.medicineAllergies} />
                    {weight(p.id) > 0 && (
                      <span className="mt-2 flex flex-wrap gap-2">
                        {!!waiting(p.id).reports && <span className="chip chip-now">{waiting(p.id).reports} not available</span>}
                        {!!waiting(p.id).missed && <span className="chip">{waiting(p.id).missed} not marked</span>}
                      </span>
                    )}
                  </span>
                  <span aria-hidden="true" className="text-lead text-rose">›</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="card card-tint">No patients yet. Add your first patient to set up their routine.</p>
        )}

        <details className="card" open={!patients.length} hidden={viewer.role === "dietitian"}>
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
