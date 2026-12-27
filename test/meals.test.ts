import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addWard, admit, confirmArrival, discharge, setNurseWard, transfer, wardBoard } from "@/lib/admissions";
import { manilaDate } from "@/lib/age";
import { createSession, viewerFromToken } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  clearCancelled, holdMeal, kitchenBoard, listHolds, markChecked, markEaten, markNotEaten, markReady, releaseHold, replyToHold, stationMeals,
} from "@/lib/meals";
import { addPatient, addStaff, updateAllergies } from "@/lib/people";
import type { Routine } from "@/lib/routine";
import { getEditor, mark, saveRoutine } from "@/lib/routines";
import type { Viewer } from "@/lib/types";

const run = `m${Date.now().toString(36)}`;
const email = (who: string) => `${who}.${run}@test.invalid`;
const clinics: string[] = [];
const LUNCH = "00000000-0000-4000-8000-000000000001";
const MED = "00000000-0000-4000-8000-000000000002";
const ALL = [0, 1, 2, 3, 4, 5, 6];
const day = (n: number) => manilaDate(new Date(Date.now() + n * 86_400_000));
// Tomorrow and after, so nothing is before the patient arrived.
const on = (n: number, time: string) => new Date(`${day(n)}T${time}:00+08:00`);

const plan = (over: Partial<Routine> = {}, foods = ["brown-rice", "tilapia"]): Routine => ({
  prescribedBy: "", prescribedOn: "", notes: "Private clinical note", targets: { calories: null, sugarG: null, sodiumMg: null },
  diet: "Low salt", restrictions: ["Soft food"], feeding: ["oral"],
  items: [
    { id: LUNCH, kind: "meal", meal: "Lunch", time: "12:00", foods: foods.map((foodId) => ({ foodId, servings: 1 })), days: ALL, start: "2026-01-01", end: "", note: "Cut small" },
    { id: MED, kind: "medicine", name: "Metformin", strength: "500 mg", amount: "1 tablet", times: ["12:00"], asNeeded: false, timing: "with", days: ALL, start: "2026-01-01", end: "", note: "", alternative: null },
  ],
  ...over,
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
async function newClinic(tag: string) {
  const clinic = await db().from("clinics").insert({ kind: "real", name: `Test ${tag} ${run}` }).select("id").single();
  clinics.push(clinic.data!.id);
  const account = await db().from("accounts")
    .insert({ clinic_id: clinic.data!.id, kind: "real", role: "doctor", name: `Dr ${tag}`, email: email(`doc-${tag}`) }).select("id").single();
  return asViewer(account.data!.id);
}

let doctor: Viewer, outsider: Viewer, nurseA: Viewer, nurseB: Viewer, dietitian: Viewer, cook: Viewer, otherCook: Viewer;
let patient: Viewer, patientId: string, wardA: string, wardB: string;

const publish = async (routine: Routine) => ok(await saveRoutine(doctor, patientId, (await getEditor(doctor, patientId))!.revision, routine, true));
const lunch = async (who: Viewer, n: number, time = "11:30") =>
  (who.role === "kitchen" ? (await kitchenBoard(who, on(n, time)))!.tickets : (await stationMeals(who, on(n, time)))!.tickets).find((t) => t.itemId === LUNCH);
const ref = async (who: Viewer, n: number, time = "11:30") => {
  const t = (await lunch(who, n, time))!;
  return { patientId: t.patientId, itemId: t.itemId, date: t.date, print: t.print };
};

beforeAll(async () => {
  doctor = await newClinic("a");
  outsider = await newClinic("b");
  const staff = async (by: Viewer, name: string, role: "nurse" | "dietitian" | "kitchen") => ok(await addStaff(by, { name, email: email(name), role })).id;
  const [a, b, d, k, o] = await Promise.all([
    staff(doctor, "NurseA", "nurse"), staff(doctor, "NurseB", "nurse"), staff(doctor, "Diet", "dietitian"),
    staff(doctor, "Cook", "kitchen"), staff(outsider, "OtherCook", "kitchen"),
  ]);
  wardA = ok(await addWard(doctor, "Ward 3A")).id;
  wardB = ok(await addWard(doctor, "Ward 3B")).id;
  ok(await setNurseWard(doctor, a, wardA));
  ok(await setNurseWard(doctor, b, wardB));
  [nurseA, nurseB, dietitian, cook, otherCook] = await Promise.all([a, b, d, k, o].map(asViewer));
  patientId = ok(await addPatient(doctor, { name: "Pat", email: email("pat"), birthDate: "1964-03-01", foodAllergies: ["shrimp"], medicineAllergies: "Penicillin" })).id;
  patient = await asViewer(patientId);
  ok(await admit(doctor, patientId, wardA, "302"));
  ok(await confirmArrival(nurseA, (await wardBoard(nurseA))!.incoming[0].id));
});

afterAll(async () => {
  if (clinics.length) await db().from("clinics").delete().in("id", clinics);
});

describe("before there is a plan", () => {
  it("says so on both screens instead of showing nothing", async () => {
    expect((await stationMeals(nurseA, on(1, "11:30")))!.noPlan).toMatchObject([{ name: "Pat", room: "302" }]);
    expect((await kitchenBoard(cook, on(1, "11:30")))!.noPlan).toMatchObject([{ name: "Pat", ward: "Ward 3A" }]);
  });
});

describe("notices", () => {
  it("reach the patient's own ward an hour before, with what the nurse needs", async () => {
    ok(await saveRoutine(doctor, patientId, 0, plan(), true));
    expect(await lunch(nurseA, 1, "10:59")).toBeUndefined();
    expect(await lunch(nurseA, 1, "11:00")).toMatchObject({
      name: "Pat", ward: "Ward 3A", room: "302", meal: "Lunch", allergies: ["shrimp"], diet: "Low salt", restrictions: ["Soft food"], feeding: ["oral"], note: "Cut small",
    });
    expect(await lunch(nurseB, 1)).toBeUndefined();
    for (const who of [doctor, dietitian, cook, patient, outsider]) expect(await stationMeals(who, on(1, "11:30")), who.name).toBeNull();
  });

  it("list the medicines due within the hour, for this ward only", async () => {
    expect((await stationMeals(nurseA, on(1, "11:00")))!.medicines).toMatchObject([{ name: "Pat", room: "302", title: "Metformin 500 mg", time: "12:00" }]);
    expect((await stationMeals(nurseA, on(1, "10:59")))!.medicines).toEqual([]);
    expect((await stationMeals(nurseB, on(1, "11:00")))!.medicines).toEqual([]);
  });

  it("does not show meals from before the patient arrived", async () => {
    expect((await stationMeals(nurseA, on(0, "12:30")))!.tickets.filter((t) => t.date === day(0) && Date.parse(`${t.date}T${t.time}:00+08:00`) < Date.now())).toEqual([]);
  });
});

describe("the kitchen", () => {
  it("sees the ticket early, and nothing clinical on it", async () => {
    const ticket = (await lunch(cook, 1, "07:00"))!;
    expect(ticket).toMatchObject({ name: "Pat", ward: "Ward 3A", allergies: ["shrimp"] });
    const text = JSON.stringify(await kitchenBoard(cook, on(1, "07:00")));
    for (const secret of ["Metformin", "Penicillin", "Private clinical note", "1964"]) expect(text, secret).not.toContain(secret);
    for (const who of [nurseA, doctor, dietitian, patient]) expect(await kitchenBoard(who, on(1, "07:00")), who.name).toBeNull();
    expect((await kitchenBoard(otherCook, on(1, "07:00")))!.tickets).toEqual([]);
  });

  it("marks trays ready; nurses check them", async () => {
    const r = await ref(cook, 1);
    for (const who of [nurseA, doctor, dietitian, patient, otherCook]) expect((await markReady(who, r, on(1, "11:10"))).ok, who.name).toBe(false);
    ok(await markReady(cook, r, on(1, "11:10")));
    for (const who of [cook, dietitian, nurseB, patient, outsider]) expect((await markChecked(who, r, on(1, "11:30"))).ok, who.name).toBe(false);
    ok(await markChecked(nurseA, r, on(1, "11:30")));
    expect(await lunch(nurseA, 1)).toMatchObject({ ready: "Cook", checked: "NurseA", changed: false });
  });

  it("must do it again when the plan changes", async () => {
    const old = await ref(cook, 1);
    await publish(plan({}, ["brown-rice", "chicken-breast"]));
    expect(await lunch(cook, 1)).toMatchObject({ ready: "", checked: "", changed: true });
    expect((await markReady(cook, old, on(1, "11:35"))).ok).toBe(false);
    ok(await markReady(cook, await ref(cook, 1), on(1, "11:35")));
    // A medicine change is not the kitchen's business and undoes nothing.
    const same = plan({}, ["brown-rice", "chicken-breast"]);
    same.items = [same.items[0]];
    await publish(same);
    expect(await lunch(cook, 1)).toMatchObject({ ready: "Cook", changed: false });
  });
});

describe("a problem with a meal", () => {
  it("holds it for everyone until clinical staff release it", async () => {
    const r = await ref(nurseA, 1);
    expect((await holdMeal(patient, r, "other", "x", on(1, "11:30"))).ok).toBe(false);
    expect((await holdMeal(nurseB, r, "other", "x", on(1, "11:30"))).ok).toBe(false);
    ok(await holdMeal(nurseA, r, "condition", "Hard to swallow today", on(1, "11:30")));
    expect((await holdMeal(cook, r, "unavailable", "again", on(1, "11:30"))).ok).toBe(false);

    const held = (await lunch(cook, 1))!;
    expect(held.hold).toMatchObject({ kind: "condition", detail: "Hard to swallow today", by: "NurseA" });
    expect((await markReady(cook, r, on(1, "11:31"))).ok).toBe(false);
    expect((await markChecked(nurseA, r, on(1, "11:31"))).ok).toBe(false);
    expect((await markEaten(nurseA, r, on(1, "11:31"))).ok).toBe(false);

    const id = held.hold!.id;
    expect(await listHolds(dietitian)).toMatchObject([{ id, patient: "Pat" }]);
    expect(await listHolds(nurseB)).toEqual([]);
    for (const who of [nurseA, dietitian, cook]) ok(await replyToHold(who, id, `from ${who.name}`));
    for (const who of [nurseB, patient, otherCook, outsider]) expect((await replyToHold(who, id, "x")).ok, who.name).toBe(false);
    expect((await lunch(cook, 1))!.hold!.replies.map((x) => x.body)).toEqual(["from NurseA", "from Diet", "from Cook"]);

    for (const who of [cook, nurseB, patient, outsider]) expect((await releaseHold(who, id)).ok, who.name).toBe(false);
    ok(await releaseHold(dietitian, id));
    expect((await lunch(cook, 1))!.hold).toBeNull();
  });

  it("blocks a meal when an allergy to it is added later", async () => {
    for (const who of [cook, patient, nurseB, outsider]) expect((await updateAllergies(who, patientId, ["chicken"], "")).ok, who.name).toBe(false);
    ok(await updateAllergies(nurseA, patientId, ["shrimp", "Chicken "], "Penicillin"));
    const ticket = (await lunch(cook, 1))!;
    expect(ticket.conflicts).toEqual(["Chicken breast, roasted, no skin"]);
    expect((await markReady(cook, await ref(cook, 1), on(1, "11:40"))).ok).toBe(false);
    expect((await markChecked(nurseA, await ref(nurseA, 1), on(1, "11:40"))).ok).toBe(false);
    ok(await updateAllergies(nurseA, patientId, ["shrimp"], "Penicillin"));
  });
});

describe("after the meal", () => {
  it("ends the notice when it is eaten or not eaten", async () => {
    const r = await ref(nurseA, 1, "12:10");
    for (const who of [cook, nurseB, patient]) expect((await markEaten(who, r, on(1, "12:10"))).ok, who.name).toBe(false);
    ok(await markEaten(nurseA, r, on(1, "12:10")));
    expect(await lunch(nurseA, 1, "12:11")).toBeUndefined();
    const { count } = await db().from("logs").select("id", { count: "exact", head: true }).eq("patient_id", patientId).eq("due_date", day(1));
    expect(count).toBe(1);

    const next = await ref(nurseA, 2, "12:10");
    ok(await markNotEaten(nurseA, next, "Asleep", on(2, "12:10")));
    expect(await lunch(nurseA, 2, "12:11")).toBeUndefined();
  });
});

describe("a tray that is already made", () => {
  it("follows the patient to the new ward and must be checked again", async () => {
    ok(await markReady(cook, await ref(cook, 3), on(3, "11:10")));
    ok(await transfer(nurseA, patientId, wardB, "101"));
    expect((await lunch(nurseA, 3))!.ready).toBe("Cook");
    ok(await confirmArrival(nurseB, (await wardBoard(nurseB))!.incoming[0].id));
    expect(await lunch(nurseA, 3)).toBeUndefined();
    expect(await lunch(nurseB, 3)).toMatchObject({ ward: "Ward 3B", room: "101", ready: "", changed: true });
  });

  it("is called back when the patient can no longer eat by mouth", async () => {
    ok(await markReady(cook, await ref(cook, 3), on(3, "11:20")));
    await publish(plan({ feeding: ["tube"], items: [] }));
    const board = (await kitchenBoard(cook, on(3, "11:30")))!;
    expect(board.tickets).toEqual([]);
    expect(board.noTray).toMatchObject([{ name: "Pat", feeding: ["tube"] }]);
    expect(board.cancelled).toMatchObject([{ name: "Pat", label: "Lunch" }]);
    expect((await clearCancelled(nurseB, board.cancelled[0].id)).ok).toBe(false);
    ok(await clearCancelled(cook, board.cancelled[0].id));
    expect((await kitchenBoard(cook, on(3, "11:31")))!.cancelled).toEqual([]);
  });

  it("is called back when the patient goes home", async () => {
    await publish(plan());
    ok(await markReady(cook, await ref(cook, 4), on(4, "11:10")));
    ok(await discharge(nurseB, patientId));
    const board = (await kitchenBoard(cook, on(4, "11:30")))!;
    expect(board.tickets).toEqual([]);
    expect(board.cancelled).toMatchObject([{ name: "Pat" }]);
  });
});

describe("the patient page is no way round", () => {
  it("cannot mark a held or unsafe meal while the patient is admitted", async () => {
    ok(await admit(doctor, patientId, wardA, "303"));
    ok(await confirmArrival(nurseA, (await wardBoard(nurseA))!.incoming[0].id));
    await publish(plan());
    const { data } = await db().from("meal_holds").insert({
      clinic_id: doctor.clinicId, patient_id: patientId, item_id: LUNCH, due_date: day(0), label: "Lunch",
      kind: "other", detail: "x", opened_by_name: "NurseA", opened_by_role: "nurse",
    }).select("id").single();
    expect((await mark(nurseA, patientId, LUNCH, "12:00")).ok).toBe(false);
    await db().from("meal_holds").delete().eq("id", data!.id);
    ok(await updateAllergies(nurseA, patientId, ["rice"], ""));
    expect((await mark(nurseA, patientId, LUNCH, "12:00")).ok).toBe(false);
    ok(await updateAllergies(nurseA, patientId, ["shrimp"], ""));
    ok(await mark(nurseA, patientId, LUNCH, "12:00"));
  });
});

describe("the database itself", () => {
  it("gives the public key nothing", async () => {
    const anyone = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!);
    for (const table of ["meal_steps", "meal_holds", "hold_replies"]) expect((await anyone.from(table).select("*").limit(1)).data?.length ?? 0, table).toBe(0);
  });
});
