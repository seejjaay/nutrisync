import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  addWard, admit, cancelTransfer, confirmArrival, discharge, getAdmission, listWards, setNurseWard, transfer, wardBoard,
} from "@/lib/admissions";
import { createInvite, createSession, viewerFromToken } from "@/lib/auth";
import { listThreads } from "@/lib/chat";
import { db } from "@/lib/db";
import { addCaregiver, addPatient, addStaff, addToCareTeam, getPatient, listPatients } from "@/lib/people";
import type { Routine } from "@/lib/routine";
import { getDay, getEditor, getProgress, getPublished, mark, report, saveRoutine, unmark } from "@/lib/routines";
import type { Viewer } from "@/lib/types";

const run = `h${Date.now().toString(36)}`;
const email = (who: string) => `${who}.${run}@test.invalid`;
const clinics: string[] = [];
const LUNCH = "00000000-0000-4000-8000-000000000001";
const routine: Routine = {
  prescribedBy: "", prescribedOn: "", notes: "", targets: { calories: null, sugarG: null, sodiumMg: null },
  items: [{ id: LUNCH, kind: "meal", meal: "Lunch", time: "12:00", foods: [{ foodId: "brown-rice", servings: 1 }], days: [0, 1, 2, 3, 4, 5, 6], start: "2026-01-01", end: "", note: "" }],
};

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
    .insert({ clinic_id: clinic.data!.id, kind: "real", role: "doctor", name: `Dr ${tag}`, email: email(`doc-${tag}`) })
    .select("id").single();
  return asViewer(account.data!.id);
}

let doctor: Viewer, outsider: Viewer, nurseA: Viewer, nurseB: Viewer, dietitian: Viewer, kitchen: Viewer;
let patient: Viewer, carer: Viewer, patientId: string, wardA: string, wardB: string, foreignWard: string;
const sees = async (viewer: Viewer) => (await getPatient(viewer, patientId)) !== null;

beforeAll(async () => {
  doctor = await newClinic("a");
  outsider = await newClinic("b");
  const staff = async (name: string, role: "nurse" | "dietitian" | "kitchen") => ok(await addStaff(doctor, { name, email: email(name), role })).id;
  const [a, b, d, k] = [await staff("NurseA", "nurse"), await staff("NurseB", "nurse"), await staff("Diet", "dietitian"), await staff("Cook", "kitchen")];
  wardA = ok(await addWard(doctor, "Ward 3A")).id;
  wardB = ok(await addWard(doctor, "Ward 3B")).id;
  foreignWard = ok(await addWard(outsider, "Ward 3A")).id;
  ok(await setNurseWard(doctor, a, wardA));
  ok(await setNurseWard(doctor, b, wardB));
  [nurseA, nurseB, dietitian, kitchen] = [await asViewer(a), await asViewer(b), await asViewer(d), await asViewer(k)];
  patientId = ok(await addPatient(doctor, { name: "Pat", email: email("pat"), birthDate: "1964-03-01", foodAllergies: [], medicineAllergies: "" })).id;
  patient = await asViewer(patientId);
  carer = await asViewer(ok(await addCaregiver(doctor, patientId, { name: "Carer", email: email("carer"), relation: "Son" })).id);
  ok(await saveRoutine(doctor, patientId, 0, routine, true));
});

afterAll(async () => {
  if (clinics.length) await db().from("clinics").delete().in("id", clinics);
});

describe("wards", () => {
  it("are set up by doctors, inside their own hospital", async () => {
    for (const who of [nurseA, dietitian, kitchen, patient]) {
      expect((await addWard(who, "Ward X")).ok, who.name).toBe(false);
      expect((await setNurseWard(who, nurseA.accountId, wardB)).ok, who.name).toBe(false);
    }
    expect((await addWard(doctor, "Ward 3A")).ok).toBe(false);
    expect((await setNurseWard(doctor, nurseA.accountId, foreignWard)).ok).toBe(false);
    expect((await setNurseWard(doctor, dietitian.accountId, wardA)).ok).toBe(false);
    expect((await listWards(doctor)).map((w) => w.name)).toEqual(["Ward 3A", "Ward 3B"]);
    expect(await listWards(patient)).toEqual([]);
  });
});

describe("before admission", () => {
  it("nobody but the care team sees the patient", async () => {
    for (const who of [nurseA, nurseB, dietitian, kitchen]) expect(await sees(who), who.name).toBe(false);
  });
});

describe("admission", () => {
  it("is started by clinical staff who can see the patient", async () => {
    for (const who of [kitchen, patient, carer, outsider, nurseA, dietitian]) {
      expect((await admit(who, patientId, wardA, "302")).ok, who.name).toBe(false);
    }
    expect((await admit(doctor, patientId, foreignWard, "302")).ok).toBe(false);
    expect((await admit(doctor, patientId, wardA, " ")).ok).toBe(false);
    ok(await admit(doctor, patientId, wardA, "302"));
    expect((await admit(doctor, patientId, wardB, "101")).ok).toBe(false);
  });

  it("shows the patient as on the way to that ward only, and opens nothing yet", async () => {
    expect((await wardBoard(nurseA))!.incoming).toMatchObject([{ name: "Pat", room: "302" }]);
    expect((await wardBoard(nurseB))!.incoming).toEqual([]);
    for (const who of [nurseA, nurseB]) expect(await sees(who), who.name).toBe(false);
    expect(await sees(dietitian)).toBe(true);
    // Still at home until they arrive, so they can still mark their own meals.
    ok(await mark(patient, patientId, LUNCH, "12:00"));
    ok(await unmark(patient, patientId, LUNCH, "12:00"));
  });

  it("is confirmed only by a nurse of that ward", async () => {
    const [{ id }] = (await wardBoard(nurseA))!.incoming;
    for (const who of [nurseB, doctor, dietitian, kitchen, patient, outsider]) expect((await confirmArrival(who, id)).ok, who.name).toBe(false);
    ok(await confirmArrival(nurseA, id));
    expect((await confirmArrival(nurseA, id)).ok).toBe(false);
    expect(await sees(nurseA)).toBe(true);
    expect(await sees(nurseB)).toBe(false);
    expect((await wardBoard(nurseA))!.patients).toMatchObject([{ name: "Pat", room: "302" }]);
    expect(await getAdmission(patient, patientId)).toMatchObject({ status: "arrived", ward: "Ward 3A", room: "302" });
  });
});

describe("while admitted", () => {
  it("lets the ward nurse and dietitian work on the plan", async () => {
    for (const who of [nurseA, dietitian]) {
      const editor = (await getEditor(who, patientId))!;
      ok(await saveRoutine(who, patientId, editor.revision, routine, true));
    }
  });

  it("leaves marking to staff", async () => {
    for (const who of [patient, carer]) {
      expect((await mark(who, patientId, LUNCH, "12:00")).ok, who.name).toBe(false);
      expect((await report(who, patientId, LUNCH, "12:00", "brown-rice", null)).ok, who.name).toBe(false);
      expect(await getDay(who, patientId), who.name).not.toBeNull();
    }
    ok(await mark(nurseA, patientId, LUNCH, "12:00"));
    expect((await unmark(patient, patientId, LUNCH, "12:00")).ok).toBe(false);
    ok(await unmark(nurseA, patientId, LUNCH, "12:00"));
  });

  it("keeps the kitchen out of every patient record", async () => {
    expect(await listPatients(kitchen)).toEqual([]);
    for (const read of [getPatient, getEditor, getPublished, getDay, getProgress, getAdmission]) {
      expect(await read(kitchen, patientId), read.name).toBeNull();
    }
    expect(await listThreads(kitchen)).toEqual([]);
    expect((await mark(kitchen, patientId, LUNCH, "12:00")).ok).toBe(false);
    expect((await saveRoutine(kitchen, patientId, 1, routine, true)).ok).toBe(false);
    expect((await addToCareTeam(doctor, patientId, kitchen.accountId)).ok).toBe(false);
  });

  it("does not let a dietitian add people or make sign-in links", async () => {
    expect((await addPatient(dietitian, { name: "No", email: email("no"), birthDate: "1980-01-01", foodAllergies: [], medicineAllergies: "" })).ok).toBe(false);
    expect((await createInvite(dietitian, patientId)).ok).toBe(false);
    expect((await addStaff(dietitian, { name: "No", email: email("no2"), role: "nurse" })).ok).toBe(false);
  });
});

describe("transfer", () => {
  it("keeps the old ward responsible until the new ward confirms", async () => {
    expect((await transfer(nurseB, patientId, wardB, "101")).ok).toBe(false);
    ok(await transfer(nurseA, patientId, wardB, "101"));
    expect(await sees(nurseA)).toBe(true);
    expect(await sees(nurseB)).toBe(false);
    const board = (await wardBoard(nurseB))!;
    expect(board.patients).toEqual([]);
    expect(board.incoming).toMatchObject([{ name: "Pat", room: "101", from: "Ward 3A" }]);

    ok(await confirmArrival(nurseB, board.incoming[0].id));
    expect(await sees(nurseA)).toBe(false);
    expect(await sees(nurseB)).toBe(true);
    expect((await wardBoard(nurseA))!.patients).toEqual([]);
    expect(await getAdmission(doctor, patientId)).toMatchObject({ status: "arrived", ward: "Ward 3B", room: "101" });
  });

  it("can be called off, and a new room in the same ward needs no arrival", async () => {
    ok(await transfer(nurseB, patientId, wardA, "305"));
    ok(await cancelTransfer(nurseB, patientId));
    expect((await wardBoard(nurseA))!.incoming).toEqual([]);
    ok(await transfer(nurseB, patientId, wardB, "102"));
    expect(await getAdmission(nurseB, patientId)).toMatchObject({ status: "arrived", ward: "Ward 3B", room: "102" });
  });
});

describe("discharge", () => {
  it("ends ward and dietitian access and hands marking back", async () => {
    for (const who of [patient, kitchen, nurseA]) expect((await discharge(who, patientId)).ok, who.name).toBe(false);
    ok(await discharge(nurseB, patientId));
    for (const who of [nurseA, nurseB, dietitian]) expect(await sees(who), who.name).toBe(false);
    expect(await sees(doctor)).toBe(true);
    expect(await getAdmission(doctor, patientId)).toBeNull();
    ok(await mark(patient, patientId, LUNCH, "12:00"));
  });
});

describe("the database itself", () => {
  it("refuses a second open admission and a ward from another hospital", async () => {
    const row = { clinic_id: doctor.clinicId, patient_id: patientId, next_ward_id: wardA, next_room: "1" };
    expect((await db().from("admissions").insert({ ...row, next_ward_id: foreignWard })).error).not.toBeNull();
    expect((await db().from("admissions").insert(row)).error).toBeNull();
    expect((await db().from("admissions").insert(row)).error).not.toBeNull();
  });
  it("gives the public key nothing", async () => {
    const anyone = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!);
    for (const table of ["wards", "admissions"]) expect((await anyone.from(table).select("*").limit(1)).data?.length ?? 0, table).toBe(0);
  });
});
