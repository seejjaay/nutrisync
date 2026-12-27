import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { manilaDate } from "@/lib/age";
import { createSession, demoSignIn, viewerFromToken } from "@/lib/auth";
import { db } from "@/lib/db";
import { addCaregiver, addPatient, addStaff, getPatient } from "@/lib/people";
import {
  cancelReferral, createReferral, getReferral, listReferrals, markNoteSeen, markReferralSeen, offerTimes, pickTime, referralCounts, sendNote,
} from "@/lib/referrals";
import type { Routine } from "@/lib/routine";
import { getEditor, saveRoutine } from "@/lib/routines";
import type { Viewer } from "@/lib/types";

const run = `f${Date.now().toString(36)}`;
const email = (who: string) => `${who}.${run}@test.invalid`;
const clinics: string[] = [];
const inDays = (n: number, time = "10:00") => new Date(`${manilaDate(new Date(Date.now() + n * 86_400_000))}T${time}:00+08:00`).toISOString();
const times = [inDays(2), inDays(3, "14:00")];
const routine = (note: string): Routine => ({
  prescribedBy: "Dr. A", prescribedOn: manilaDate(), notes: note, targets: { calories: null, sugarG: null, sodiumMg: null },
  items: [{ id: "00000000-0000-4000-8000-000000000001", kind: "meal", meal: "Lunch", time: "12:00", foods: [{ foodId: "brown-rice", servings: 1 }], days: [0, 1, 2, 3, 4, 5, 6], start: "2026-01-01", end: "", note: "" }],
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

let doctor: Viewer, specialist: Viewer, bystander: Viewer, nurse: Viewer, outsider: Viewer;
let patient: Viewer, carer: Viewer, child: Viewer, childCarer: Viewer, patientId: string, childId: string, id: string;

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
  const staff = async (name: string, role: "doctor" | "nurse") => asViewer(ok(await addStaff(doctor, { name, email: email(name), role })).id);
  [specialist, bystander, nurse] = [await staff("specialist", "doctor"), await staff("bystander", "doctor"), await staff("nurse", "nurse")];
  const add = async (who: string, birthDate: string) =>
    ok(await addPatient(doctor, { name: who, email: email(who), birthDate, foodAllergies: ["shrimp"], medicineAllergies: "" })).id;
  patientId = await add("Pat", "1964-03-01");
  childId = await add("Kid", `${Number(manilaDate().slice(0, 4)) - 9}-01-01`);
  await db().from("care_team").insert([patientId, childId].map((p) => ({ patient_id: p, staff_id: nurse.accountId, clinic_id: doctor.clinicId })));
  carer = await asViewer(ok(await addCaregiver(doctor, patientId, { name: "Carer", email: email("carer"), relation: "Son" })).id);
  childCarer = await asViewer(ok(await addCaregiver(doctor, childId, { name: "Parent", email: email("parent"), relation: "Mother" })).id);
  patient = await asViewer(patientId);
  child = await asViewer(childId);
  ok(await saveRoutine(doctor, patientId, 0, routine("first"), true));
});

afterAll(async () => {
  if (clinics.length) await db().from("clinics").delete().in("id", clinics);
});

describe("referring", () => {
  it("is only for a doctor on the care team, to another doctor of the clinic", async () => {
    for (const who of [nurse, patient, carer, specialist, outsider]) {
      expect((await createReferral(who, patientId, specialist.accountId, "Please review")).ok, who.name).toBe(false);
    }
    for (const to of [doctor.accountId, nurse.accountId, outsider.accountId]) {
      expect((await createReferral(doctor, patientId, to, "Please review")).ok).toBe(false);
    }
    expect((await createReferral(doctor, patientId, specialist.accountId, "  ")).ok).toBe(false);
    id = ok(await createReferral(doctor, patientId, specialist.accountId, "Please review the plan")).id;
    expect((await createReferral(doctor, patientId, specialist.accountId, "Again")).ok).toBe(false);
  });

  it("shows the new doctor only the reason until a time is picked", async () => {
    const view = (await getReferral(specialist, id))!;
    expect(view).toMatchObject({ viewing: "receiver", reason: "Please review the plan", patient: "Pat", shared: null });
    expect(await getPatient(specialist, patientId)).toBeNull();
    for (const who of [bystander, outsider]) expect(await getReferral(who, id), who.name).toBeNull();
  });
});

describe("times", () => {
  it("are offered by the new doctor only, in the future, three at most", async () => {
    for (const who of [doctor, nurse, patient, bystander]) expect((await offerTimes(who, id, times)).ok, who.name).toBe(false);
    expect((await offerTimes(specialist, id, [inDays(-1)])).ok).toBe(false);
    expect((await offerTimes(specialist, id, [])).ok).toBe(false);
    expect((await offerTimes(specialist, id, [inDays(1), inDays(2), inDays(3), inDays(4)])).ok).toBe(false);
    ok(await offerTimes(specialist, id, times));
  });

  it("shows the family exactly what will be shared before they pick", async () => {
    const view = (await getReferral(carer, id))!;
    expect(view.viewing).toBe("family");
    expect(view.preview).toMatchObject({ name: "Pat", foodAllergies: ["shrimp"], version: 1 });
    expect(view.preview!.routine!.notes).toBe("first");
  });

  it("is picked by the family, from what was offered, after seeing the current routine", async () => {
    for (const who of [doctor, nurse, specialist, bystander, childCarer]) expect((await pickTime(who, id, times[0], 1)).ok, who.name).toBe(false);
    expect((await pickTime(carer, id, inDays(9), 1)).ok).toBe(false);
    ok(await saveRoutine(doctor, patientId, (await getEditor(doctor, patientId))!.revision, routine("second"), true));
    const stale = await pickTime(carer, id, times[0], 1);
    expect(stale.ok).toBe(false);
    ok(await pickTime(carer, id, times[0], 2));
    expect((await pickTime(patient, id, times[1], 2)).ok).toBe(false);
  });

  it("then gives the new doctor a copy that later changes don't touch", async () => {
    ok(await saveRoutine(doctor, patientId, (await getEditor(doctor, patientId))!.revision, routine("third"), true));
    const view = (await getReferral(specialist, id))!;
    expect(view.shared!.routine!.notes).toBe("second");
    expect(await getPatient(specialist, patientId)).toBeNull();
  });
});

describe("the visit and the note", () => {
  it("belong to the new doctor", async () => {
    expect((await sendNote(specialist, id, "Too early")).ok).toBe(false);
    for (const who of [doctor, nurse, carer]) expect((await markReferralSeen(who, id)).ok, who.name).toBe(false);
    ok(await markReferralSeen(specialist, id));
    for (const who of [doctor, patient]) expect((await sendNote(who, id, "x")).ok).toBe(false);
    ok(await sendNote(specialist, id, "Plan looks right. Keep going."));
  });

  it("reaches the care team, not the family", async () => {
    expect((await getReferral(doctor, id))!.note).toBe("Plan looks right. Keep going.");
    expect((await getReferral(nurse, id))!.note).toBe("Plan looks right. Keep going.");
    for (const who of [patient, carer]) expect((await getReferral(who, id))!.note, who.name).toBeNull();
  });

  it("stays flagged to the referring doctor until seen", async () => {
    expect((await referralCounts(doctor)).notes).toBe(1);
    expect((await markNoteSeen(nurse, id)).ok).toBe(false);
    ok(await markNoteSeen(doctor, id));
    expect((await referralCounts(doctor)).notes).toBe(0);
  });
});

describe("cancelling and children", () => {
  it("lets only the referring doctor cancel, which ends the new doctor's access", async () => {
    const other = ok(await createReferral(doctor, childId, specialist.accountId, "Allergy check")).id;
    ok(await offerTimes(specialist, other, times));
    for (const who of [nurse, specialist, childCarer]) expect((await cancelReferral(who, other)).ok, who.name).toBe(false);

    // A patient under 18 neither sees nor handles it; the caregiver does.
    expect(await getReferral(child, other)).toBeNull();
    expect(await listReferrals(child)).toEqual([]);
    expect((await pickTime(child, other, times[0], 0)).ok).toBe(false);
    expect((await referralCounts(childCarer)).toPick).toBe(1);

    ok(await cancelReferral(doctor, other));
    expect(await getReferral(specialist, other)).toBeNull();
    expect((await referralCounts(childCarer)).toPick).toBe(0);
  });
});

describe("demo copies", () => {
  it("start with a referral waiting for the family", async () => {
    const signedIn = (await demoSignIn("liza"))!;
    const viewer = (await viewerFromToken("demo", signedIn.token))!;
    clinics.push(viewer.clinicId);
    expect(await listReferrals(viewer)).toMatchObject([{ status: "offered" }]);
  });
});

describe("the database itself", () => {
  it("gives the public key no referrals", async () => {
    const anyone = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!);
    const { data } = await anyone.from("referrals").select("*").limit(1);
    expect(data?.length ?? 0).toBe(0);
  });
});
