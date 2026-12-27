import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { manilaDate } from "@/lib/age";
import { listAlerts, markSeen } from "@/lib/alerts";
import { createSession, demoSignIn, viewerFromToken } from "@/lib/auth";
import { db } from "@/lib/db";
import { addPatient, addStaff, listPatients } from "@/lib/people";
import type { Routine } from "@/lib/routine";
import { getDay, getProgress, mark, report, saveRoutine, unreport } from "@/lib/routines";
import type { Viewer } from "@/lib/types";

const run = `u${Date.now().toString(36)}`;
const email = (who: string) => `${who}.${run}@test.invalid`;
const clinics: string[] = [];
const lunch = "00000000-0000-4000-8000-000000000001";
const withOther = "00000000-0000-4000-8000-000000000002";
const without = "00000000-0000-4000-8000-000000000003";
const ALL = [0, 1, 2, 3, 4, 5, 6];
const common = { days: ALL, start: "2026-01-01", end: "", note: "" };
const routine: Routine = {
  prescribedBy: "Dr. A", prescribedOn: manilaDate(), notes: "",
  targets: { calories: 1600, sugarG: 40, sodiumMg: 1500 },
  items: [
    { id: lunch, kind: "meal", meal: "Lunch", time: "12:00", foods: [{ foodId: "brown-rice", servings: 1 }, { foodId: "tilapia", servings: 1 }], ...common },
    { id: withOther, kind: "medicine", name: "Losartan", strength: "50 mg", amount: "1 tablet", times: ["08:00"], asNeeded: false, timing: "after", alternative: { name: "Losartan", strength: "25 mg", amount: "2 tablets" }, ...common },
    { id: without, kind: "medicine", name: "Metformin", strength: "500 mg", amount: "1 tablet", times: ["07:30"], asNeeded: false, timing: "with", alternative: null, ...common },
  ],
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

let doctor: Viewer, outsider: Viewer, offTeam: Viewer, patient: Viewer, patientId: string;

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
  offTeam = await asViewer(ok(await addStaff(doctor, { name: "Nurse Off", email: email("off"), role: "nurse" })).id);
  patientId = ok(await addPatient(doctor, {
    name: "Pat", email: email("pat"), birthDate: "1964-03-01", foodAllergies: ["egg"], medicineAllergies: "",
  })).id;
  patient = await asViewer(patientId);
  ok(await saveRoutine(doctor, patientId, 0, routine, true));
});

afterAll(async () => {
  if (clinics.length) await db().from("clinics").delete().in("id", clinics);
});

const entry = async (id: string) => (await getDay(patient, patientId))!.entries.find((e) => e.itemId === id)!;
const alerts = async (who: Viewer) => (await listAlerts(who)).reports.filter((r) => r.patientId === patientId);

describe("a food that isn't available", () => {
  it("offers swaps that avoid allergies", async () => {
    const fish = (await entry(lunch)).foods!.find((f) => f.foodId === "tilapia")!;
    expect(fish.options.length).toBeGreaterThan(0);
    expect(fish.options.map((o) => o.foodId)).not.toContain("boiled-egg");
  });

  it("records the swap, shows it, and alerts the care team", async () => {
    const choice = (await entry(lunch)).foods!.find((f) => f.foodId === "tilapia")!.options[0];
    ok(await report(patient, patientId, lunch, "12:00", "tilapia", choice.foodId));
    const after = await entry(lunch);
    expect(after.detail).toContain(choice.name);
    expect(after.foods!.find((f) => f.foodId === "tilapia")!.swap?.foodId).toBe(choice.foodId);
    expect(await alerts(doctor)).toMatchObject([{ wanted: "Tilapia, cooked", instead: choice.name, by: "Pat" }]);
  });

  it("refuses a swap that wasn't offered", async () => {
    expect((await report(patient, patientId, lunch, "12:00", "brown-rice", "peanuts")).ok).toBe(false);
    expect((await report(patient, patientId, lunch, "12:00", "banana", "apple")).ok).toBe(false);
  });

  it("counts the swapped food once eaten", async () => {
    ok(await mark(patient, patientId, lunch, "12:00"));
    const { data } = await db().from("logs").select("snapshot").eq("patient_id", patientId).eq("item_id", lunch).single();
    const foods = (data!.snapshot as { foods: { foodId: string }[] }).foods.map((f) => f.foodId);
    expect(foods).toContain("brown-rice");
    expect(foods).not.toContain("tilapia");
    expect((await report(patient, patientId, lunch, "12:00", "brown-rice", null)).ok).toBe(false);
  });
});

describe("a medicine that isn't available", () => {
  it("shows only what the care team approved", async () => {
    expect((await entry(withOther)).alternative).toEqual({ name: "Losartan", strength: "25 mg", amount: "2 tablets" });
    expect((await entry(without)).alternative).toBeNull();
  });

  it("records the approved alternative", async () => {
    ok(await report(patient, patientId, withOther, "08:00", "", "alternative"));
    const after = await entry(withOther);
    expect(after.title).toBe("Losartan 25 mg");
    expect(after.detail).toContain("2 tablets");
    expect(after.reported).toBe(true);
  });

  it("only tells the care team when nothing was approved", async () => {
    expect((await report(patient, patientId, without, "07:30", "", "alternative")).ok).toBe(false);
    ok(await report(patient, patientId, without, "07:30", "", null));
    const after = await entry(without);
    expect(after).toMatchObject({ title: "Metformin 500 mg", reported: true, done: false });
    expect((await alerts(doctor)).find((a) => a.wanted === "Metformin 500 mg")?.instead).toBeNull();
  });

  it("can be taken back the same day", async () => {
    ok(await unreport(patient, patientId, without, "07:30", ""));
    expect((await entry(without)).reported).toBe(false);
  });
});

describe("who sees alerts", () => {
  it("is only the care team", async () => {
    expect((await alerts(doctor)).length).toBeGreaterThan(0);
    expect(await alerts(offTeam)).toEqual([]);
    expect(await alerts(outsider)).toEqual([]);
    expect(await alerts(patient)).toEqual([]);
  });

  it("lets only the care team mark one as seen", async () => {
    const [first] = await alerts(doctor);
    for (const who of [patient, offTeam, outsider]) expect((await markSeen(who, first.id)).ok, who.name).toBe(false);
    ok(await markSeen(doctor, first.id));
    expect((await alerts(doctor)).map((a) => a.id)).not.toContain(first.id);
  });

  it("refuses reports and progress from another clinic", async () => {
    expect((await report(outsider, patientId, without, "07:30", "", null)).ok).toBe(false);
    expect((await unreport(outsider, patientId, withOther, "08:00", "")).ok).toBe(false);
    expect(await getProgress(outsider, patientId)).toBeNull();
    expect(await getProgress(offTeam, patientId)).toBeNull();
  });
});

describe("progress", () => {
  it("shows the patient and the care team the same week", async () => {
    const mine = (await getProgress(patient, patientId))!;
    const theirs = (await getProgress(doctor, patientId))!;
    expect(mine.meals).toEqual(theirs.meals);
    expect(mine.meals.done).toBe(1);
    expect(mine.days.at(-1)!.eaten.calories).toBeGreaterThan(0);
  });

  it("gives a demo copy a week of history to look at", async () => {
    const signedIn = (await demoSignIn("dr-reyes"))!;
    const viewer = (await viewerFromToken("demo", signedIn.token))!;
    clinics.push(viewer.clinicId);
    for (const p of await listPatients(viewer)) {
      const week = (await getProgress(viewer, p.id))!;
      expect(week.meals.done, p.name).toBeGreaterThan(15);
      expect(week.missed.length, p.name).toBeGreaterThan(0);
    }
    expect((await listAlerts(viewer)).reports.length).toBeGreaterThan(0);
  });
});

describe("the database itself", () => {
  it("gives the public key no reports", async () => {
    const anyone = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!);
    const { data } = await anyone.from("reports").select("*").limit(1);
    expect(data?.length ?? 0).toBe(0);
  });
});
