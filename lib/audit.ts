import "server-only";
import { db, rows } from "./db";
import type { Viewer } from "./types";

export async function audit(viewer: Viewer, action: string, patientId: string | null = null, detail = "") {
  rows(await db().from("audit").insert({
    clinic_id: viewer.clinicId, actor_id: viewer.accountId, patient_id: patientId, action, detail,
  }));
}
