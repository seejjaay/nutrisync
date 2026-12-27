import type { Metadata } from "next";
import { KindIcon, Plate, Ring, type Glyph } from "@/components/art";
import { MarkButton } from "@/components/day";
import { PatientSwitcher } from "@/components/switcher";
import { Unavailable } from "@/components/unavailable";
import { Allergies, Avatar } from "@/components/ui";
import { clock, firstName, greeting, todayLabel } from "@/lib/format";
import { getAdmission } from "@/lib/admissions";
import { getPatient, listPatients } from "@/lib/people";
import { entryState, groupDay, MEALS } from "@/lib/routine";
import { getDay, type Entry } from "@/lib/routines";
import { ROLE_LABEL } from "@/lib/rules";
import { pageMode, requireViewer } from "@/lib/session";

export const metadata: Metadata = { title: "Today" };

const glyph = (entry: Entry): Glyph =>
  entry.kind === "medicine" ? "medicine" : (MEALS.find((m) => m === entry.title) ?? "Lunch");

export default async function TodayPage({ params, searchParams }: PageProps<"/[mode]/today">) {
  const mode = await pageMode(params);
  const viewer = await requireViewer(mode, ["patient", "caregiver"]);
  const patients = await listPatients(viewer);
  const { patient: wanted } = await searchParams;
  const chosen = patients.find((p) => p.id === wanted) ?? patients[0];
  if (!chosen) return <p className="card">You aren&apos;t linked to a patient yet. Ask the care team to add you.</p>;
  const [patient, day] = await Promise.all([getPatient(viewer, chosen.id), getDay(viewer, chosen.id)]);
  if (!patient || !day) return <p className="card">You no longer have access to this patient.</p>;

  const caring = viewer.role === "caregiver";
  const stay = await getAdmission(viewer, patient.id);
  const inHospital = !!stay && stay.status !== "expected";
  const whose = caring ? `${firstName(patient.name)}’s` : "Your";
  const expected = day.entries.filter((e) => !e.early);
  const groups = groupDay(expected, day.now);
  const sections = [
    { title: "Now", items: groups.now },
    { title: "Next", items: groups.next },
    { title: "Later today", items: groups.later },
    { title: "Done", items: groups.done },
  ].filter((s) => s.items.length);

  const card = (entry: Entry) => {
    const state = entryState(entry.time, day.now, entry.done);
    return (
      <li key={`${entry.itemId}-${entry.time}`} className={`card card-${entry.kind} !p-4 sm:!p-5`}>
        <div className="flex items-start gap-4">
          <KindIcon glyph={glyph(entry)} />
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2">
              <span className="font-extrabold text-muted">{clock(entry.time)}</span>
              {state === "late" && <span className="chip chip-alert">⚠ Late</span>}
              {state === "due" && <span className="chip chip-now">Now</span>}
              {state === "done" && <span className="chip chip-meal">✓ Done{entry.markedBy && ` by ${firstName(entry.markedBy)}`}</span>}
            </p>
            <h3 className="text-lead">{entry.title}</h3>
            <p>{entry.detail}</p>
            {entry.note && <p className="text-small text-muted">{entry.note}</p>}
          </div>
        </div>
        {!inHospital && <div className="mt-3 flex flex-wrap items-start justify-end gap-2">
          {!entry.done && (
            <Unavailable mode={mode} patientId={patient.id} itemId={entry.itemId} time={entry.time} name={entry.title}
              foods={entry.kind === "meal" ? entry.foods : null} alternative={entry.alternative}
              usingAlternative={entry.usingAlternative} reported={entry.reported} />
          )}
          <MarkButton mode={mode} patientId={patient.id} itemId={entry.itemId} time={entry.time} done={entry.done}
            label={entry.kind === "meal" ? "Eaten" : "Taken"} name={entry.title} />
        </div>}
      </li>
    );
  };

  const total = expected.length;
  const done = groups.done.length;

  return (
    <>
      <header className="hero mb-5 flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="!text-card sm:!text-title">{greeting()}, {firstName(viewer.name)}</h1>
          <p className="mt-1 opacity-90">{todayLabel()}</p>
          {total > 0 && (
            <p className="mt-3 font-extrabold">
              {done === total ? `All done for today. ${caring ? "Nice work, both of you." : "Nice work."}` : `${done} of ${total} done`}
            </p>
          )}
        </div>
        {total > 0 ? <Ring done={done} total={total} /> : <Avatar look={viewer.child ? "child" : viewer.role} name={viewer.name} size={88} />}
      </header>

      {caring && <PatientSwitcher mode={mode} page="/today" patients={patients} chosen={patient.id} />}
      {inHospital && (
        <p className="notice notice-ok mb-5">
          🏥 {stay.ward}, room {stay.room}. While {caring ? "they are" : "you are"} in hospital, the nurses record meals and medicines.
        </p>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid gap-6">
          {!total && !day.asNeeded.length && (
            <section className="card py-8 text-center">
              <Plate className="mx-auto w-full max-w-48" />
              <h2 className="mt-4">{day.published ? "Nothing scheduled today" : "No routine yet"}</h2>
              <p className="mx-auto mt-2 max-w-md text-muted">
                {day.published
                  ? `${whose} routine has nothing for today. Enjoy the day.`
                  : `When the care team publishes ${whose.toLowerCase()} routine, meals and medicines appear here in time order.`}
              </p>
            </section>
          )}
          {sections.map((section) => (
            <section key={section.title} aria-label={section.title}>
              <h2 className="mb-3">{section.title}</h2>
              <ul className="grid gap-3">{section.items.map(card)}</ul>
            </section>
          ))}
          {!!day.asNeeded.length && (
            <section aria-label="Only when needed">
              <h2 className="mb-3">Only when needed</h2>
              <ul className="grid gap-3">
                {day.asNeeded.map((a) => (
                  <li key={a.itemId} className="card card-medicine !p-4 sm:!p-5">
                    <div className="flex items-start gap-4">
                      <KindIcon glyph="medicine" />
                      <div className="min-w-0 flex-1">
                        <h3 className="text-lead">{a.title}</h3>
                        <p>{a.detail}</p>
                        {a.note && <p className="text-small text-muted">{a.note}</p>}
                        {!!a.taken.length && <p className="mt-1 text-small font-bold">Taken today at {a.taken.map(clock).join(", ")}</p>}
                      </div>
                    </div>
                    {!inHospital && <div className="mt-3 flex flex-wrap items-start justify-end gap-2">
                      <Unavailable mode={mode} patientId={patient.id} itemId={a.itemId} time="needed" name={a.title}
                        foods={null} alternative={a.alternative} usingAlternative={a.usingAlternative} reported={a.reported} />
                      <MarkButton mode={mode} patientId={patient.id} itemId={a.itemId} time="now" done={false} label="Taken just now" name={a.title} />
                    </div>}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="grid gap-5" aria-label="About this patient">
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
          </section>
          <section className="card" aria-labelledby="allergy-title">
            <h2 id="allergy-title" className="mb-3">Allergies</h2>
            <Allergies food={patient.foodAllergies} medicine={patient.medicineAllergies} />
            <p className="mt-3 text-small text-muted">Tell the care team if this is wrong or incomplete.</p>
          </section>
        </aside>
      </div>
    </>
  );
}
