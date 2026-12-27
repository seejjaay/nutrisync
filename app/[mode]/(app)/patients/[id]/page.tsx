import type { Metadata } from "next";
import Link from "next/link";
import { KindIcon } from "@/components/art";
import { notFound } from "next/navigation";
import { addCaregiver, addToCareTeam, createLink, createReferral, saveAllergies } from "@/app/actions";
import { AdmissionCard } from "@/components/admission-card";
import { ActionForm, LinkButton } from "@/components/forms";
import { ReferralCard } from "@/components/referral-card";
import { Allergies, Avatar, PageHead } from "@/components/ui";
import { clock, dateTime, firstName } from "@/lib/format";
import { path } from "@/lib/mode";
import { getAdmission, listWards } from "@/lib/admissions";
import { getPatient, listStaff } from "@/lib/people";
import { listReferrals, referralTargets } from "@/lib/referrals";
import { dietOf, FEEDING_LABEL } from "@/lib/routine";
import { getDay, getEditor, getPublished } from "@/lib/routines";
import { CLINICAL, ROLE_LABEL } from "@/lib/rules";
import { pageMode, requireViewer } from "@/lib/session";
import type { Person } from "@/lib/types";

export const metadata: Metadata = { title: "Patient" };

export default async function PatientPage({ params }: PageProps<"/[mode]/patients/[id]">) {
  const mode = await pageMode(params);
  const viewer = await requireViewer(mode, CLINICAL);
  const { id } = await params;
  const patient = await getPatient(viewer, id);
  if (!patient) notFound();
  const [editor, day] = await Promise.all([getEditor(viewer, id), getDay(viewer, id)]);
  const done = day?.entries.filter((e) => e.done).length ?? 0;
  const expected = day?.entries.filter((e) => !e.early) ?? [];
  const open = expected.filter((e) => !e.done && e.time <= day!.now);
  const [referrals, targets] = await Promise.all([listReferrals(viewer), referralTargets(viewer, id)]);
  const sent = referrals.filter((r) => r.patientId === id);
  const others = (await listStaff(viewer)).filter((s) => s.role !== "kitchen" && !patient.careTeam.some((t) => t.id === s.id));
  const [admission, wards, published] = await Promise.all([getAdmission(viewer, id), listWards(viewer), getPublished(viewer, id)]);
  const meal = published && dietOf(published.routine);
  const meals = published?.routine.items.filter((i) => i.kind === "meal").sort((a, b) => a.time.localeCompare(b.time)) ?? [];
  // Dietitians work on plans; sign-in links and caregivers stay with doctors and nurses.
  const manages = viewer.role !== "dietitian";

  const access = (p: Person) =>
    !manages ? null : mode === "real" && !p.email ? (
      <p className="text-small text-muted">No email, so no sign-in of their own.</p>
    ) : (
      <LinkButton action={createLink.bind(null, mode, p.id)} name={p.name} label={p.hasPassword ? "Reset password link" : "Sign-in link"} />
    );

  return (
    <>
      <Link href={path(mode, "/patients")} className="mb-2 inline-block text-small font-bold">‹ All patients</Link>
      <div className="flex items-start gap-4">
        <Avatar look={patient.age < 18 ? "child" : "patient"} name={patient.name} size={72} />
        <PageHead title={patient.name} sub={`${patient.age} years old`} />
      </div>
      <section className="hero mb-5 flex flex-wrap items-center gap-4" aria-labelledby="routine-title">
        <div className="min-w-56 flex-1">
          <h2 id="routine-title">Food and medicine routine</h2>
          <p className="mt-1 opacity-90">
            {editor?.published ? `Published by ${editor.published.publishedBy}, ${dateTime(editor.published.publishedAt)}` : "Not published yet"}
            {editor?.unpublished && ". There are unpublished changes."}
          </p>
          {!!expected.length && (
            <>
              <p className="mt-2 font-extrabold">Today: {done} of {expected.length} done</p>
              {!!open.length && (
                <ul aria-label="Not marked yet" className="mt-2 flex flex-wrap items-center gap-2">
                  <li className="text-small opacity-90">Not marked yet:</li>
                  {open.map((e) => <li key={`${e.itemId}-${e.time}`} className="chip">{clock(e.time)} {e.title}</li>)}
                </ul>
              )}
            </>
          )}
        </div>
        <span className="flex flex-wrap gap-2">
          {editor?.published && <Link href={path(mode, `/patients/${patient.id}/progress`)} className="btn">View progress</Link>}
          {editor?.published && <Link href={path(mode, `/print/${patient.id}`)} className="btn">Print</Link>}
          <Link href={path(mode, `/patients/${patient.id}/routine`)} className="btn">
            {editor?.published ? "Edit routine" : `Set up ${firstName(patient.name)}’s routine`}
          </Link>
        </span>
      </section>
      <nav aria-label="Monitoring" className="mb-5 grid gap-3 sm:grid-cols-3">
        <Link href={path(mode, `/patients/${patient.id}/feeding`)} className="card card-link card-medicine flex items-center gap-3 !p-4">
          <KindIcon glyph="feed" size={44} />
          <span>
            <span className="card-title block font-extrabold">Feeding and fluids ›</span>
            <span className="text-small text-muted">Tube and IV feeds, intake and output</span>
          </span>
        </Link>
        <Link href={path(mode, `/patients/${patient.id}/vitals`)} className="card card-link card-vital flex items-center gap-3 !p-4">
          <KindIcon glyph="vitals" size={44} />
          <span>
            <span className="card-title block font-extrabold">Vital signs ›</span>
            <span className="text-small text-muted">Readings, limits and check schedule</span>
          </span>
        </Link>
        <Link href={path(mode, `/patients/${patient.id}/labs`)} className="card card-link card-lab flex items-center gap-3 !p-4">
          <KindIcon glyph="lab" size={44} />
          <span>
            <span className="card-title block font-extrabold">Lab results ›</span>
            <span className="text-small text-muted">Results as the lab reported them</span>
          </span>
        </Link>
      </nav>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="grid gap-5">
          <AdmissionCard mode={mode} patientId={patient.id} admission={admission} wards={wards} />

          <section className="card" aria-labelledby="profile-title">
            <h2 id="profile-title" className="mb-3 flex items-center gap-3"><KindIcon glyph="Lunch" size={34} />Meal profile</h2>
            <dl className="grid gap-2">
              <div><dt className="text-small text-muted">Ward and room</dt><dd className="font-extrabold">{admission?.ward ? `${admission.ward}, room ${admission.room}` : "At home"}</dd></div>
              <div><dt className="text-small text-muted">Prescribed diet</dt><dd className="font-extrabold">{meal?.diet || "Not set"}</dd></div>
              <div><dt className="text-small text-muted">Restrictions</dt><dd>{meal?.restrictions.length ? meal.restrictions.join(", ") : "None"}</dd></div>
              <div><dt className="text-small text-muted">Feeding method</dt><dd>{meal ? meal.feeding.map((f) => FEEDING_LABEL[f]).join(" + ") : "Not set"}</dd></div>
              <div><dt className="text-small text-muted">Scheduled meals</dt><dd>{meals.length ? meals.map((m) => `${m.meal} ${clock(m.kind === "meal" ? m.time : "")}`).join(", ") : "None"}</dd></div>
            </dl>
          </section>

          <section className="card" aria-labelledby="allergy-title">
            <h2 id="allergy-title" className="mb-3">Allergies</h2>
            <Allergies food={patient.foodAllergies} medicine={patient.medicineAllergies} />
            <details className="mt-4 border-t border-line pt-4">
              <summary className="btn btn-small">Edit allergies</summary>
              <div className="pt-4">
                <ActionForm action={saveAllergies.bind(null, mode, patient.id)} submit="Save allergies">
                  <label><span className="label">Food allergies</span><input className="field" name="food" defaultValue={patient.foodAllergies.join(", ")} autoComplete="off" /><span className="hint">Separate with commas.</span></label>
                  <label><span className="label">Medicine allergies</span><input className="field" name="medicine" defaultValue={patient.medicineAllergies} maxLength={500} autoComplete="off" /></label>
                </ActionForm>
              </div>
            </details>
          </section>

          {manages && <section className="card" aria-labelledby="access-title">
            <h2 id="access-title" className="mb-2">{patient.name}&apos;s sign-in</h2>
            <p className="mb-3 text-muted">They can view the routine and mark it done. They can&apos;t change it.</p>
            {access({ id: patient.id, name: patient.name, role: "patient", email: patient.email, hasPassword: patient.hasPassword, child: patient.age < 18 })}
          </section>}
        </div>

        <div className="grid gap-5">
          <section className="card" aria-labelledby="carer-title">
            <h2 id="carer-title" className="mb-3">Caregivers</h2>
            {!patient.caregivers.length && <p className="text-muted">No caregiver yet. Add a trusted family member.</p>}
            <ul className="grid gap-4">
              {patient.caregivers.map((c) => (
                <li key={c.id} className="grid gap-2">
                  <span className="flex items-center gap-3 leading-tight">
                    <Avatar look="caregiver" name={c.name} />
                    <span><span className="block font-extrabold">{c.name}</span><span className="text-small text-muted">{c.relation}</span></span>
                  </span>
                  {access(c)}
                </li>
              ))}
            </ul>
            <details className="mt-4 border-t border-line pt-4" hidden={!manages}>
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
                  <Avatar look={s.role} name={s.name} />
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

      {(!!sent.length || !!targets.length) && (
        <section className="mt-5 grid gap-3" aria-labelledby="referral-title">
          <h2 id="referral-title">Referrals</h2>
          {sent.map((r) => <ReferralCard key={r.id} mode={mode} referral={r} />)}
          {!!targets.length && (
            <details className="card">
              <summary className="btn btn-small">＋ Refer to another doctor</summary>
              <div className="pt-4">
                <ActionForm action={createReferral.bind(null, mode, patient.id)} submit="Send referral">
                  <label>
                    <span className="label">Doctor</span>
                    <select className="field" name="to" required defaultValue="">
                      <option value="" disabled>Choose a doctor</option>
                      {targets.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                  </label>
                  <label>
                    <span className="label">Reason</span>
                    <textarea className="field" name="reason" rows={3} maxLength={600} required />
                    <span className="hint">The new doctor sees this now, and the routine only after the family picks a time.</span>
                  </label>
                </ActionForm>
              </div>
            </details>
          )}
        </section>
      )}
    </>
  );
}
