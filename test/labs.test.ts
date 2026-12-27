import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addWard, admit } from "@/lib/admissions";
import { createSession, viewerFromToken } from "@/lib/auth";
import { db } from "@/lib/db";
import { getLabs, recordLab, strikeLab } from "@/lib/labs";
import { addPatient, addStaff } from "@/lib/people";
import type { Viewer } from "@/lib/types";

const run = `l${Date.now().toString(36)}`;
const email = (who: string) => `${who}.${run}@test.invalid`;
const clinics: string[] = [];

async function asViewer(accountId: string): Promise<Viewer> {
  const viewer = await viewerFromToken("real", await createSession(accountId));
  if (!viewer) throw new Error("no viewer");
  return viewer;
}
function ok<T>(result: ({ ok: true } & T) | { ok: false; error: string }) {
  if (!result.ok) throw new Error(result.error);
  return result;
}
async function newClinic(tag: string) {
  const clinic = await db().from("clinics").insert({ kind: "real", name: `Test ${tag} ${run}` }).select("id").single();
  clinics.push(clinic.data!.id);
  const account = await db().from("accounts")
    .insert({ clinic_id: clinic.data!.id, kind: "real", role: "doctor", name: `Dr ${tag}`, email: email(`doc-${tag}`) }).select("id").single();
  return asViewer(account.data!.id);
}

let doctor: Viewer, outsider: Viewer, dietitian: Viewer, cook: Viewer, patient: Viewer, patientId: string;
const entry = { test: "Potassium", result: "4.2", unit: "mmol/L", takenOn: "2026-12-26", note: "" };

beforeAll(async () => {
  doctor = await newClinic("a");
  outsider = await newClinic("b");
  dietitian = await asViewer(ok(await addStaff(doctor, { name: "Diet", email: email("diet"), role: "dietitian" })).id);
  cook = await asViewer(ok(await addStaff(doctor, { name: "Cook", email: email("cook"), role: "kitchen" })).id);
  patientId = ok(await addPatient(doctor, { name: "Pat", email: email("pat"), birthDate: "1964-03-01", foodAllergies: [], medicineAllergies: "" })).id;
  patient = await asViewer(patientId);
  ok(await admit(doctor, patientId, ok(await addWard(doctor, "A")).id, "1"));
});

afterAll(async () => {
  if (clinics.length) await db().from("clinics").delete().in("id", clinics);
});

describe("lab results", () => {
  it("are recorded by doctors and nurses only, with the fields filled in", async () => {
    for (const who of [dietitian, cook, patient, outsider]) expect((await recordLab(who, patientId, entry)).ok, who.name).toBe(false);
    for (const bad of [{ test: " " }, { result: "" }, { takenOn: "yesterday" }, { takenOn: "2999-01-01" }]) {
      expect((await recordLab(doctor, patientId, { ...entry, ...bad })).ok, JSON.stringify(bad)).toBe(false);
    }
    ok(await recordLab(doctor, patientId, entry));
  });

  it("are read by clinical staff, exactly as written, and by no one else", async () => {
    const [row] = (await getLabs(dietitian, patientId))!;
    expect(row).toMatchObject({ test: "Potassium", result: "4.2", unit: "mmol/L", takenOn: "2026-12-26", by: "Dr a", struck: null });
    for (const who of [cook, patient, outsider]) expect(await getLabs(who, patientId), who.name).toBeNull();
  });

  it("are never edited: a mistake is struck out with a reason and stays", async () => {
    const [row] = (await getLabs(doctor, patientId))!;
    expect((await strikeLab(doctor, row.id, " ")).ok).toBe(false);
    for (const who of [dietitian, cook, patient, outsider]) expect((await strikeLab(who, row.id, "typo")).ok, who.name).toBe(false);
    ok(await strikeLab(doctor, row.id, "Wrong patient"));
    expect((await getLabs(doctor, patientId))![0]).toMatchObject({ struck: "Wrong patient", struckBy: "Dr a", result: "4.2" });
    expect((await strikeLab(doctor, row.id, "again")).ok).toBe(false);
  });
});
