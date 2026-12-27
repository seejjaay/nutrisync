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
import { listPatients, wardPlaces } from "@/lib/people";
import { listHolds } from "@/lib/meals";
import { groupByWard, type Flags } from "@/lib/patient-status";
import { publishedIds } from "@/lib/routines";
import { openVitalAlerts } from "@/lib/vitals";
import { listReferrals } from "@/lib/referrals";
import { pageMode, requireViewer } from "@/lib/session";

export const metadata: Metadata = { title: "Patients" };

export default async function PatientsPage({ params }: PageProps<"/[mode]/patients">) {
  const mode = await pageMode(params);
  const viewer = await requireViewer(mode, CLINICAL);
  const [everyone, alerts, referrals, places, holds, readings, planned] = await Promise.all([
    listPatients(viewer), listAlerts(viewer), listReferrals(viewer), wardPlaces(viewer), listHolds(viewer), openVitalAlerts(viewer), publishedIds(viewer),
  ]);
  const incoming = referrals.filter((r) => r.viewing === "receiver");
  const count = <T extends { patientId: string }>(list: T[], id: string) => list.filter((x) => x.patientId === id).length;
  const flags = (id: string): Flags => ({
    vital: count(readings, id),
    held: count(holds, id),
    noPlan: places.has(id) && !planned.has(id),
    reports: count(alerts.reports, id),
    missed: count(alerts.missed, id),
  });
  const patients = everyone;
  const groups = groupByWard(everyone, places, flags);
  const some = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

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
          <div className="grid gap-6">
            {groups.map((group) => (
              <section key={group.title} aria-label={group.title}>
                {groups.length > 1 && <h2 className="mb-3">{group.title}</h2>}
                <ul className="grid gap-3">
                  {group.patients.map((p) => {
                    const f = flags(p.id);
                    const place = places.get(p.id);
                    return (
                      <li key={p.id}>
                        <Link href={path(mode, `/patients/${p.id}`)} className="card card-link flex items-center gap-4 !p-4">
                          <Avatar look={p.age < 18 ? "child" : "patient"} name={p.name} size={52} />
                          <span className="min-w-0 flex-1">
                            <span className="block font-extrabold">{p.name}</span>
                            <span className="mb-2 block text-small text-muted">{place && `Room ${place.room} · `}{p.age} years old</span>
                            <span className="mb-2 flex flex-wrap gap-2 empty:hidden">
                              {!!f.vital && <span className="chip chip-now">⚠ {some(f.vital, "reading", "readings")} over limit</span>}
                              {!!f.held && <span className="chip chip-now">⚠ {some(f.held, "meal", "meals")} on hold</span>}
                              {f.noPlan && <span className="chip chip-now">No meal plan</span>}
                              {!!f.reports && <span className="chip chip-now">{f.reports} not available</span>}
                              {!!f.missed && <span className="chip">{f.missed} not marked</span>}
                              {place?.coming && <span className="chip">On the way</span>}
                            </span>
                            <Allergies food={p.foodAllergies} medicine={p.medicineAllergies} />
                          </span>
                          <span aria-hidden="true" className="text-lead text-rose">›</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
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
