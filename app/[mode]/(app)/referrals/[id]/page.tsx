import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cancelReferral, markNoteSeen, markReferralSeen, offerTimes, sendReferralNote } from "@/app/actions";
import { ActionButton } from "@/components/action-button";
import { ActionForm } from "@/components/forms";
import { PickTime } from "@/components/pick-time";
import { RoutineTable } from "@/components/routine-table";
import { Allergies, PageHead } from "@/components/ui";
import { dateTime } from "@/lib/format";
import { path } from "@/lib/mode";
import { statusText } from "@/lib/referral-text";
import { getReferral, type Shared } from "@/lib/referrals";
import { pageMode, requireViewer } from "@/lib/session";

export const metadata: Metadata = { title: "Referral" };

function SharedView({ shared }: { shared: Shared }) {
  return (
    <>
      <p className="mb-3"><strong>{shared.name}</strong>, {shared.age} years old</p>
      <div className="mb-4"><Allergies food={shared.foodAllergies} medicine={shared.medicineAllergies} /></div>
      {shared.routine ? <RoutineTable routine={shared.routine} /> : <p className="text-muted">No routine has been published yet.</p>}
    </>
  );
}

export default async function ReferralPage({ params }: PageProps<"/[mode]/referrals/[id]">) {
  const mode = await pageMode(params);
  const viewer = await requireViewer(mode);
  const { id } = await params;
  const referral = await getReferral(viewer, id);
  if (!referral) notFound();
  const { viewing, status, preview, shared } = referral;
  const back = viewing === "family" ? "/routine" : viewing === "receiver" ? "/patients" : `/patients/${referral.patientId}`;

  return (
    <>
      <PageHead
        title={viewing === "receiver" ? `Referral: ${referral.patient}` : `Referral to ${referral.to}`}
        sub={statusText(referral, viewing)}
        back={<Link href={path(mode, back)}>‹ Back</Link>}
      />
      <div className="grid max-w-3xl gap-5">
        <section className="card" aria-labelledby="reason-title">
          <h2 id="reason-title" className="mb-2">Reason</h2>
          <p>{referral.reason}</p>
          <p className="mt-2 text-small text-muted">From {referral.from} to {referral.to}</p>
          {referral.chosen && <p className="mt-2 font-extrabold">Visit: {dateTime(referral.chosen)}{referral.chosenBy && <span className="font-normal text-muted"> (picked by {referral.chosenBy})</span>}</p>}
        </section>

        {viewing === "receiver" && (status === "requested" || status === "offered") && (
          <section className="card" aria-labelledby="times-title">
            <h2 id="times-title" className="mb-2">{status === "offered" ? "Change the times you offered" : "Offer up to three times"}</h2>
            {status === "offered" && <p className="mb-3 text-muted">Offered now: {referral.times.map(dateTime).join("; ")}</p>}
            <ActionForm action={offerTimes.bind(null, mode, id)} submit="Send times to the family">
              {[1, 2, 3].map((n) => (
                <label key={n}><span className="label">Time {n}{n > 1 && " (optional)"}</span><input className="field" type="datetime-local" name="time" required={n === 1} /></label>
              ))}
            </ActionForm>
          </section>
        )}

        {viewing === "family" && status === "offered" && preview && (
          <>
            <section className="card" aria-labelledby="share-title">
              <h2 id="share-title" className="mb-1">What {referral.to} will see</h2>
              <p className="mb-4 text-muted">Only the reason above and this. Your messages and progress are not shared.</p>
              <div className="overflow-x-auto"><SharedView shared={preview} /></div>
            </section>
            <section className="card">
              <PickTime mode={mode} id={id} version={preview.version} times={referral.times.map((t) => ({ value: t, label: dateTime(t) }))} />
            </section>
          </>
        )}

        {viewing === "receiver" && status === "booked" && (
          <ActionButton action={markReferralSeen.bind(null, mode, id)} label="✓ Mark as seen" className="btn btn-primary" />
        )}

        {viewing === "receiver" && status === "seen" && (
          <section className="card" aria-labelledby="note-title">
            <h2 id="note-title" className="mb-2">Note to {referral.from}</h2>
            <ActionForm action={sendReferralNote.bind(null, mode, id)} submit="Send note">
              <label><span className="label">Your note</span><textarea className="field" name="note" rows={4} maxLength={1000} required /></label>
            </ActionForm>
          </section>
        )}

        {referral.note && (
          <section className="card card-tint" aria-labelledby="back-title">
            <h2 id="back-title" className="mb-2">Note from {referral.to}</h2>
            <p className="whitespace-pre-wrap">{referral.note}</p>
            {referral.mine && !referral.noteSeen && <div className="mt-3"><ActionButton action={markNoteSeen.bind(null, mode, id)} label="✓ Mark as read" /></div>}
          </section>
        )}

        {shared && (
          <section className="card" aria-labelledby="shared-title">
            <h2 id="shared-title" className="mb-1">Shared with {referral.to}</h2>
            <p className="mb-4 text-small text-muted">A read-only copy from when the time was picked.</p>
            <div className="overflow-x-auto"><SharedView shared={shared} /></div>
          </section>
        )}

        {referral.mine && ["requested", "offered", "booked"].includes(status) && (
          <ActionButton action={cancelReferral.bind(null, mode, id)} label="Cancel this referral" className="btn btn-small" />
        )}
      </div>
    </>
  );
}
