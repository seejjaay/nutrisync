import type { Metadata } from "next";
import Link from "next/link";
import { Allergies, Avatar, PageHead } from "@/components/ui";
import { firstName, greeting, todayLabel } from "@/lib/format";
import { path } from "@/lib/mode";
import { getPatient, listPatients } from "@/lib/people";
import { ROLE_LABEL } from "@/lib/rules";
import { pageMode, requireViewer } from "@/lib/session";

export const metadata: Metadata = { title: "Today" };

export default async function TodayPage({ params, searchParams }: PageProps<"/[mode]/today">) {
  const mode = await pageMode(params);
  const viewer = await requireViewer(mode, ["patient", "caregiver"]);
  const patients = await listPatients(viewer);
  const { patient: wanted } = await searchParams;
  const chosen = patients.find((p) => p.id === wanted) ?? patients[0];
  const patient = chosen ? await getPatient(viewer, chosen.id) : null;
  const caring = viewer.role === "caregiver";

  return (
    <>
      <PageHead title={`${greeting()}, ${firstName(viewer.name)}`} sub={todayLabel()} />
      {!patient ? (
        <p className="card">You aren&apos;t linked to a patient yet. Ask the care team to add you.</p>
      ) : (
        <>
          {caring && (
            <nav aria-label="Who you care for" className="mb-5 flex flex-wrap items-center gap-2">
              <span className="text-muted">Caring for</span>
              {patients.map((p) => (
                <Link key={p.id} href={path(mode, `/today?patient=${p.id}`)} aria-current={p.id === patient.id ? "true" : undefined}
                  className={`btn btn-small ${p.id === patient.id ? "btn-primary" : ""}`}>{p.name}</Link>
              ))}
            </nav>
          )}
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <section className="card card-tint py-10 text-center" aria-labelledby="routine-title">
              <h2 id="routine-title">No routine yet</h2>
              <p className="mx-auto mt-2 max-w-md text-muted">
                When the care team publishes {caring ? `${firstName(patient.name)}’s` : "your"} routine, meals and medicines appear here in time order.
              </p>
            </section>
            <div className="grid gap-5">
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
              </section>
              <section className="card" aria-labelledby="allergy-title">
                <h2 id="allergy-title" className="mb-3">Allergies</h2>
                <Allergies food={patient.foodAllergies} medicine={patient.medicineAllergies} />
                <p className="mt-3 text-small text-muted">Tell the care team if this is wrong or incomplete.</p>
              </section>
            </div>
          </div>
        </>
      )}
    </>
  );
}
