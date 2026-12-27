import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { answerConsultation, askConsultation, chooseConsultation, closeConsultation, offerConsultation } from "@/app/actions";
import { ActionButton } from "@/components/action-button";
import { Plate } from "@/components/art";
import { ActionForm } from "@/components/forms";
import { PageHead } from "@/components/ui";
import { listConsultations, TOPICS, type Consultation } from "@/lib/consults";
import { dateTime } from "@/lib/format";
import { path } from "@/lib/mode";
import { listPatients } from "@/lib/people";
import { homeFor } from "@/lib/rules";
import { pageMode, requireViewer } from "@/lib/session";

export const metadata: Metadata = { title: "Consultations" };

const STATUS = { requested: "Waiting for a dietitian", answered: "Answered", offered: "Pick a time", booked: "Booked", closed: "Finished" };

export default async function ConsultationsPage({ params }: PageProps<"/[mode]/consultations">) {
  const mode = await pageMode(params);
  const viewer = await requireViewer(mode);
  if (viewer.role === "kitchen" || viewer.child) redirect(path(mode, homeFor(viewer)));
  const family = viewer.role === "patient" || viewer.role === "caregiver";
  const dietitian = viewer.role === "dietitian";
  const [list, patients] = await Promise.all([listConsultations(viewer), family ? listPatients(viewer) : Promise.resolve([])]);
  const open = list.filter((c) => c.status !== "closed").sort((a, b) => Number(b.status === "requested") - Number(a.status === "requested"));
  const done = list.filter((c) => c.status === "closed");

  const card = (c: Consultation) => (
    <li key={c.id} className="card grid gap-3">
      <p className="flex flex-wrap items-center justify-between gap-2">
        <strong>{c.topic}{!family && ` · ${c.patient}`}</strong>
        <span className={`chip ${c.status === "offered" || (dietitian && c.status === "requested") ? "chip-now" : ""}`}>{STATUS[c.status]}</span>
      </p>
      <p>{c.question}</p>
      <p className="text-small text-muted">Asked by {c.by}, {dateTime(c.at)}</p>
      {c.reply && <p className="rounded-2xl bg-mint-tint p-3"><strong>{c.dietitian}:</strong> {c.reply}</p>}
      {c.status === "booked" && c.chosen && (
        <p className="font-extrabold">
          Online consultation: {dateTime(c.chosen)}{" "}
          <a href={c.meetingUrl} target="_blank" rel="noreferrer">Join the meeting</a>
        </p>
      )}
      {c.status === "offered" && family && (
        <ActionForm action={chooseConsultation.bind(null, mode, c.id)} submit="Book this time">
          <fieldset className="grid gap-2">
            <legend className="label">Choose a time with {c.dietitian}</legend>
            {c.times.map((t, i) => (
              <label key={t} className="flex min-h-12 items-center gap-3 rounded-2xl border-2 border-line bg-white px-4 font-extrabold">
                <input type="radio" name="time" value={t} className="h-5 w-5 accent-berry" defaultChecked={i === 0} />{dateTime(t)}
              </label>
            ))}
          </fieldset>
        </ActionForm>
      )}
      {c.status === "offered" && !family && <p className="text-small text-muted">Offered: {c.times.map(dateTime).join("; ")}</p>}
      {dietitian && c.status !== "closed" && (
        <div className="flex flex-wrap items-start gap-2 border-t border-line pt-3 [&>details[open]]:basis-full">
          {c.status !== "booked" && (
            <details>
              <summary className="btn btn-small btn-primary">Offer times online</summary>
              <div className="pt-3">
                <ActionForm action={offerConsultation.bind(null, mode, c.id)} submit="Send times">
                  {[1, 2, 3].map((n) => <label key={n}><span className="label">Time {n}{n > 1 && " (optional)"}</span><input className="field" type="datetime-local" name="time" required={n === 1} /></label>)}
                  <label><span className="label">Meeting link</span><input className="field" type="url" name="url" placeholder="https://" required /></label>
                </ActionForm>
              </div>
            </details>
          )}
          <details>
            <summary className={`btn btn-small ${c.status === "booked" ? "btn-primary" : ""}`}>Write a reply</summary>
            <div className="pt-3">
              <ActionForm action={answerConsultation.bind(null, mode, c.id)} submit="Send reply">
                <label><span className="label">Your answer</span><textarea className="field" name="reply" rows={3} maxLength={1000} required /></label>
              </ActionForm>
            </div>
          </details>
          <ActionButton action={closeConsultation.bind(null, mode, c.id)} label="Mark finished" className="btn btn-small btn-quiet" />
        </div>
      )}
    </li>
  );

  return (
    <>
      <PageHead title={family ? "Ask a dietitian" : "Consultations"}
        sub={family ? "Online, so you don't need to travel for a question" : dietitian ? "Questions from patients and families" : "Your patients' requests"} />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid gap-5">
          {!list.length && (
            <div className="card py-8 text-center">
              <Plate className="mx-auto w-full max-w-48" />
              <p className="mt-4 text-muted">No consultation requests yet.</p>
            </div>
          )}
          <ul className="grid gap-4">{open.map(card)}</ul>
          {!!done.length && <ul className="grid gap-4" aria-label="Finished">{done.map(card)}</ul>}
        </div>
        {family && !!patients.length && (
          <section className="card" aria-labelledby="ask-title">
            <h2 id="ask-title" className="mb-3">New request</h2>
            {patients.map((p) => (
              <details key={p.id} open={patients.length === 1}>
                <summary className={`btn btn-small mb-3 ${patients.length === 1 ? "hidden" : ""}`}>About {p.name}</summary>
                <ActionForm action={askConsultation.bind(null, mode, p.id)} submit="Send request">
                  <label><span className="label">Topic</span><select className="field" name="topic">{TOPICS.map((t) => <option key={t}>{t}</option>)}</select></label>
                  <label><span className="label">Your question</span><textarea className="field" name="question" rows={4} maxLength={800} required /></label>
                </ActionForm>
              </details>
            ))}
            <p className="mt-3 text-small text-muted">Not for emergencies. If it can&apos;t wait, call your local emergency number.</p>
          </section>
        )}
      </div>
    </>
  );
}
