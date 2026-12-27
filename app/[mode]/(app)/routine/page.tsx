import type { Metadata } from "next";
import Link from "next/link";
import { KindIcon, Plate } from "@/components/art";
import { ReferralCard } from "@/components/referral-card";
import { PatientSwitcher } from "@/components/switcher";
import { PageHead } from "@/components/ui";
import { clock, dateTime, firstName } from "@/lib/format";
import { path } from "@/lib/mode";
import { listPatients } from "@/lib/people";
import { DAY_NAMES, itemDetail, itemTitle, type Item } from "@/lib/routine";
import { listReferrals } from "@/lib/referrals";
import { getPublished } from "@/lib/routines";
import { pageMode, requireViewer } from "@/lib/session";

export const metadata: Metadata = { title: "My routine" };

const times = (item: Item) =>
  item.kind === "meal" ? [item.time] : item.asNeeded ? [] : item.times;

const when = (item: Item) => {
  const days = item.days.length === 7 ? "Every day" : item.days.map((d) => DAY_NAMES[d]).join(", ");
  return item.kind === "medicine" && item.asNeeded ? "Only when needed" : days;
};

export default async function RoutinePage({ params, searchParams }: PageProps<"/[mode]/routine">) {
  const mode = await pageMode(params);
  const viewer = await requireViewer(mode, ["patient", "caregiver"]);
  const patients = await listPatients(viewer);
  const { patient: wanted } = await searchParams;
  const patient = patients.find((p) => p.id === wanted) ?? patients[0];
  if (!patient) return <p className="card">You aren&apos;t linked to a patient yet. Ask the care team to add you.</p>;
  const [published, referrals] = await Promise.all([getPublished(viewer, patient.id), listReferrals(viewer)]);
  const mine = referrals.filter((r) => r.patientId === patient.id);
  const caring = viewer.role === "caregiver";
  const routine = published?.routine;
  const order = (a: Item, b: Item) => (times(a)[0] ?? "99").localeCompare(times(b)[0] ?? "99");
  const groups = routine
    ? [
        { title: "Medicines", items: routine.items.filter((i) => i.kind === "medicine").sort(order) },
        { title: "Meals", items: routine.items.filter((i) => i.kind === "meal").sort(order) },
      ].filter((g) => g.items.length)
    : [];

  return (
    <>
      <PageHead
        title={caring ? `${firstName(patient.name)}’s routine` : "My routine"}
        sub={published ? `Updated by ${published.publishedBy}, ${dateTime(published.publishedAt)}` : "Set by the care team"}
      />
      {caring && <PatientSwitcher mode={mode} page="/routine" patients={patients} chosen={patient.id} />}
      {!!mine.length && (
        <ul aria-label="Referrals" className="mb-5 grid gap-3 lg:max-w-xl">
          {mine.map((r) => <li key={r.id}><ReferralCard mode={mode} referral={r} /></li>)}
        </ul>
      )}
      {routine && <p className="mb-5"><Link href={path(mode, `/print/${patient.id}`)} className="btn">Print this routine</Link></p>}
      {!routine ? (
        <section className="card py-8 text-center">
          <Plate className="mx-auto w-full max-w-xs" />
          <h2 className="mt-4">No routine yet</h2>
          <p className="mt-2 text-muted">It appears here once the care team publishes it.</p>
        </section>
      ) : (
        <div className="grid gap-6">
          {routine.notes && (
            <p className="card card-tint"><strong>From the care team: </strong>{routine.notes}</p>
          )}
          <div className="grid items-start gap-6 lg:grid-cols-2">
            {groups.map((group) => (
              <section key={group.title} aria-label={group.title}>
                <h2 className="mb-3">{group.title}</h2>
                <ul className="grid gap-3">
                  {group.items.map((item) => (
                    <li key={item.id} className={`card card-${item.kind} flex items-start gap-4 !p-4 sm:!p-5`}>
                      <KindIcon glyph={item.kind === "meal" ? item.meal : "medicine"} />
                      <div className="min-w-0 flex-1">
                        <p className="font-extrabold text-muted">{times(item).map(clock).join(" and ")}</p>
                        <h3 className="text-lead">{itemTitle(item)}</h3>
                        <p>{itemDetail(item)}</p>
                        <p className="mt-1 text-small text-muted">{when(item)}{item.note && `. ${item.note}`}</p>
                        {item.kind === "medicine" && item.alternative && (
                          <p className="mt-1 text-small"><strong>If unavailable, approved instead:</strong> {item.alternative.name} {item.alternative.strength}, {item.alternative.amount}</p>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
          <p className="text-small text-muted">Only your care team can change this. Ask them if something doesn&apos;t look right.</p>
        </div>
      )}
    </>
  );
}
