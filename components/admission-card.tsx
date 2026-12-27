import { admitPatient, cancelTransfer, dischargePatient, transferPatient } from "@/app/actions";
import type { Admission, Ward } from "@/lib/admissions";
import type { Mode } from "@/lib/mode";
import { ActionButton } from "./action-button";
import { ActionForm } from "./forms";

function WardFields({ wards }: { wards: Ward[] }) {
  return (
    <>
      <label><span className="label">Ward</span>
        <select className="field" name="ward" required defaultValue="">
          <option value="" disabled>Choose a ward</option>
          {wards.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
        </select>
      </label>
      <label><span className="label">Room</span><input className="field" name="room" required maxLength={20} autoComplete="off" /></label>
    </>
  );
}

/** Where the patient is: at home, on the way, in a ward, or moving. */
export function AdmissionCard({ mode, patientId, admission, wards }: { mode: Mode; patientId: string; admission: Admission | null; wards: Ward[] }) {
  return (
    <section className="card" aria-labelledby="stay-title">
      <h2 id="stay-title" className="mb-2">Hospital stay</h2>
      {!admission ? (
        <>
          <p className="mb-3 text-muted">At home. Admit them so the ward and kitchen get their meals.</p>
          {wards.length ? (
            <details>
              <summary className="btn btn-small">＋ Admit to a ward</summary>
              <div className="pt-4">
                <ActionForm action={admitPatient.bind(null, mode, patientId)} submit="Admit"><WardFields wards={wards} /></ActionForm>
              </div>
            </details>
          ) : <p className="text-small text-muted">Add a ward on the Team page first.</p>}
        </>
      ) : (
        <div className="grid gap-3">
          <p className="font-extrabold">
            {admission.status === "expected" && `On the way to ${admission.nextWard}, room ${admission.nextRoom}. Waiting for the ward to confirm.`}
            {admission.status === "arrived" && `${admission.ward}, room ${admission.room}`}
            {admission.status === "transferring" && `${admission.ward}, room ${admission.room}. Moving to ${admission.nextWard}, room ${admission.nextRoom}: waiting for that ward to confirm.`}
          </p>
          {admission.status === "arrived" && (
            <details>
              <summary className="btn btn-small">Move to another ward or room</summary>
              <div className="pt-4"><ActionForm action={transferPatient.bind(null, mode, patientId)} submit="Move"><WardFields wards={wards} /></ActionForm></div>
            </details>
          )}
          {admission.status === "transferring" && <ActionButton action={cancelTransfer.bind(null, mode, patientId)} label="Cancel the move" className="btn btn-small" />}
          <ActionButton action={dischargePatient.bind(null, mode, patientId)} label={admission.status === "expected" ? "Cancel admission" : "Discharge"} className="btn btn-small" />
        </div>
      )}
    </section>
  );
}
