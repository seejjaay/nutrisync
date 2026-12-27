import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { manilaDate } from "@/lib/age";
import { createSession, demoSignIn, viewerFromToken } from "@/lib/auth";
import { db } from "@/lib/db";
import { addCaregiver, addPatient, addStaff, listPatients } from "@/lib/people";
import type { Routine } from "@/lib/routine";
import { getDay, getEditor, getPublished, mark, saveRoutine, unmark } from "@/lib/routines";
import type { Viewer } from "@/lib/types";

const run = `r${Date.now().toString(36)}`;
const email = (who: string) => `${who}.${run}@test.invalid`;
const clinics: string[] = [];
const today = manilaDate();
const item = "00000000-0000-4000-8000-000000000001";
const med = "00000000-0000-4000-8000-000000000002";
const ALL = [0, 1, 2, 3, 4, 5, 6];

const routine = (time = "07:00"): Routine => ({
  prescribedBy: "Dr. A", prescribedOn: today, notes: "",
  targets: { calories: 1600, sugarG: 40, sodiumMg: 1500 },
  items: [
    { id: item, kind: "meal", meal: "Breakfast", time, foods: [{ foodId: "oatmeal", servings: 1 }], days: ALL, start: "2026-01-01", end: "", note: "" },
    { id: med, kind: "medicine", name: "Metformin", strength: "500 mg", amount: "1 tablet", times: ["07:30"], asNeeded: false, timing: "with", days: ALL, start: "2026-01-01", end: "", note: "", alternative: null },
  ],
});

async function asViewer(accountId: string): Promise<Viewer> {
  const viewer = await viewerFromToken("real", await createSession(accountId));
  if (!viewer) throw new Error("no viewer");
  return viewer;
}
function ok<T>(result: ({ ok: true } & T) | { ok: false; error: string }) {
  if (!result.ok) throw new Error(result.error);
  return result;
}

let doctor: Viewer, nurse: Viewer, outsider: Viewer, patient: Viewer, carer: Viewer, patientId: string;

async function newClinic(tag: string) {
  const clinic = await db().from("clinics").insert({ kind: "real", name: `Test ${tag} ${run}` }).select("id").single();
  clinics.push(clinic.data!.id);
  const account = await db().from("accounts")
    .insert({ clinic_id: clinic.data!.id, kind: "real", role: "doctor", name: `Dr ${tag}`, email: email(`doc-${tag}`) })
    .select("id").single();
  return asViewer(account.data!.id);
}

beforeAll(async () => {
  doctor = await newClinic("a");
  outsider = await newClinic("b");
  const nurseId = ok(await addStaff(doctor, { name: "Nurse Carla", email: email("nurse"), role: "nurse" })).id;
  patientId = ok(await addPatient(doctor, {
    name: "Pat", email: email("pat"), birthDate: "1964-03-01", foodAllergies: ["peanut"], medicineAllergies: "",
  })).id;
  await db().from("care_team").insert({ patient_id: patientId, staff_id: nurseId, clinic_id: doctor.clinicId });
  nurse = await asViewer(nurseId);
  patient = await asViewer(patientId);
  carer = await asViewer(ok(await addCaregiver(doctor, patientId, { name: "Carer", email: email("carer"), relation: "Son" })).id);
});

afterAll(async () => {
  if (clinics.length) await db().from("clinics").delete().in("id", clinics);
});

describe("publishing", () => {
  it("keeps a draft from the patient until it is published", async () => {
    ok(await saveRoutine(doctor, patientId, 0, routine(), false));
    expect(await getPublished(patient, patientId)).toBeNull();
    expect((await getDay(patient, patientId))?.entries).toEqual([]);
  });

  it("shows the patient what a nurse publishes", async () => {
    const editor = (await getEditor(nurse, patientId))!;
    ok(await saveRoutine(nurse, patientId, editor.revision, routine("06:45"), true));
    const seen = (await getPublished(patient, patientId))!;
    expect(seen.version).toBe(1);
    expect(seen.publishedBy).toBe("Nurse Carla");
    expect(seen.routine.items[0]).toMatchObject({ time: "06:45" });
  });

  it("never silently overwrites someone else's change", async () => {
    const stale = (await getEditor(doctor, patientId))!.revision;
    ok(await saveRoutine(nurse, patientId, stale, routine("07:00"), true));
    const late = await saveRoutine(doctor, patientId, stale, routine("09:00"), true);
    expect(late.ok).toBe(false);
    expect(!late.ok && late.error).toContain("Nurse Carla");
    expect((await getPublished(patient, patientId))!.version).toBe(2);
  });

  it("refuses patients, caregivers and other clinics, even calling directly", async () => {
    const revision = (await getEditor(doctor, patientId))!.revision;
    for (const who of [patient, carer, outsider]) {
      expect((await saveRoutine(who, patientId, revision, routine("10:00"), true)).ok, who.role).toBe(false);
      expect(await getEditor(who, patientId)).toBeNull();
    }
    expect(await getPublished(outsider, patientId)).toBeNull();
    expect((await getPublished(patient, patientId))!.version).toBe(2);
  });

  it("refuses a food the patient is allergic to", async () => {
    const bad = routine();
    (bad.items[0] as Extract<Routine["items"][number], { kind: "meal" }>).foods = [{ foodId: "peanut-butter", servings: 1 }];
    const revision = (await getEditor(doctor, patientId))!.revision;
    expect((await saveRoutine(doctor, patientId, revision, bad, true)).ok).toBe(false);
  });
});

describe("marking", () => {
  const entry = async (who: Viewer, id: string) => (await getDay(who, patientId))!.entries.find((e) => e.itemId === id)!;

  it("lets the patient mark an item once, and records who did", async () => {
    ok(await mark(patient, patientId, item, "07:00"));
    ok(await mark(patient, patientId, item, "07:00"));
    expect(await entry(nurse, item)).toMatchObject({ done: true, markedBy: "Pat", title: "Breakfast" });
    const { count } = await db().from("logs").select("id", { count: "exact", head: true }).eq("patient_id", patientId);
    expect(count).toBe(1);
  });

  it("lets a caregiver mark and undo", async () => {
    ok(await mark(carer, patientId, med, "07:30"));
    expect((await entry(patient, med)).done).toBe(true);
    ok(await unmark(carer, patientId, med, "07:30"));
    expect((await entry(patient, med)).done).toBe(false);
  });

  it("only marks what is really due today", async () => {
    expect((await mark(patient, patientId, item, "23:00")).ok).toBe(false);
    expect((await mark(patient, patientId, "00000000-0000-4000-8000-00000000000f", "07:00")).ok).toBe(false);
    expect((await mark(outsider, patientId, med, "07:30")).ok).toBe(false);
    expect((await unmark(outsider, patientId, item, "07:00")).ok).toBe(false);
    expect(await getDay(outsider, patientId)).toBeNull();
  });

  it("keeps what was done when the routine changes", async () => {
    const without = routine();
    without.items = [without.items[1]];
    ok(await saveRoutine(doctor, patientId, (await getEditor(doctor, patientId))!.revision, without, true));
    expect(await entry(patient, item)).toMatchObject({ done: true, title: "Breakfast" });
  });
});

describe("demo copies", () => {
  it("start with published routines for both patients", async () => {
    const signedIn = (await demoSignIn("nurse-carla"))!;
    const viewer = (await viewerFromToken("demo", signedIn.token))!;
    clinics.push(viewer.clinicId);
    for (const p of await listPatients(viewer)) {
      const published = await getPublished(viewer, p.id);
      expect(published?.routine.items.length, p.name).toBeGreaterThan(3);
    }
  });
});

describe("the database itself", () => {
  it("gives the public key nothing", async () => {
    const anyone = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!);
    for (const table of ["routine_drafts", "routine_versions", "logs"]) {
      const { data } = await anyone.from(table).select("*").limit(1);
      expect(data?.length ?? 0, table).toBe(0);
    }
    const call = await anyone.rpc("save_routine", {
      p_patient: patientId, p_clinic: doctor.clinicId, p_revision: 0, p_content: {}, p_by: null, p_by_name: "x", p_publish: true,
    });
    expect(call.error).not.toBeNull();
  });
});
