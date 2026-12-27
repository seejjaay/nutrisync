import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addWard, admit, confirmArrival, setNurseWard, wardBoard } from "@/lib/admissions";
import { manilaDate, manilaTime } from "@/lib/age";
import { createSession, viewerFromToken } from "@/lib/auth";
import { listThreads, sendMessage, getThread } from "@/lib/chat";
import {
  closeConsultation, listConsultations, offerConsultTimes, pickConsultTime, replyConsultation, requestConsultation,
} from "@/lib/consults";
import { db } from "@/lib/db";
import { escalationTargets, listEscalations, markAnswered, passOn } from "@/lib/escalations";
import { addFeedOrder, getFeeding, giveFeed, recordFluid, stationFeeds, stopFeedOrder, strikeFluid } from "@/lib/feeding";
import { addCaregiver, addPatient, addStaff, getPatient } from "@/lib/people";
import type { Routine } from "@/lib/routine";
import { saveRoutine } from "@/lib/routines";
import type { Viewer } from "@/lib/types";
import { getVitals, markVitalSeen, openVitalAlerts, recordVitals, setVitalPlan, stationChecks } from "@/lib/vitals";

const run = `k${Date.now().toString(36)}`;
const email = (who: string) => `${who}.${run}@test.invalid`;
const clinics: string[] = [];
const soon = (minutes: number) => manilaTime(new Date(Date.now() + minutes * 60_000));
const plan = (feeding: Routine["feeding"]): Routine => ({
  prescribedBy: "", prescribedOn: "", notes: "", targets: { calories: null, sugarG: null, sodiumMg: null }, feeding, items: [],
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

let doctor: Viewer, outsider: Viewer, nurse: Viewer, otherNurse: Viewer, dietitian: Viewer, cook: Viewer;
let patient: Viewer, carer: Viewer, patientId: string;

beforeAll(async () => {
  doctor = await newClinic("a");
  outsider = await newClinic("b");
  const staff = async (name: string, role: "nurse" | "dietitian" | "kitchen") => ok(await addStaff(doctor, { name, email: email(name), role })).id;
  const [n, o, d, k] = await Promise.all([staff("Nurse", "nurse"), staff("Other", "nurse"), staff("Diet", "dietitian"), staff("Cook", "kitchen")]);
  const [wardA, wardB] = [ok(await addWard(doctor, "A")).id, ok(await addWard(doctor, "B")).id];
  ok(await setNurseWard(doctor, n, wardA));
  ok(await setNurseWard(doctor, o, wardB));
  [nurse, otherNurse, dietitian, cook] = await Promise.all([n, o, d, k].map(asViewer));
  patientId = ok(await addPatient(doctor, { name: "Pat", email: email("pat"), birthDate: "1964-03-01", foodAllergies: [], medicineAllergies: "" })).id;
  patient = await asViewer(patientId);
  carer = await asViewer(ok(await addCaregiver(doctor, patientId, { name: "Carer", email: email("carer"), relation: "Son" })).id);
  ok(await admit(doctor, patientId, wardA, "1"));
  ok(await confirmArrival(nurse, (await wardBoard(nurse))!.incoming[0].id));
  ok(await saveRoutine(doctor, patientId, 0, plan(["tube"]), true));
});

afterAll(async () => {
  if (clinics.length) await db().from("clinics").delete().in("id", clinics);
});

describe("tube and IV feeding", () => {
  const order = () => ({ route: "tube", product: "Standard formula", amountMl: 250, rate: "100 mL/hr", times: [soon(30)], note: "" });

  it("is ordered by clinical staff, only for a feeding method on the plan", async () => {
    for (const who of [cook, patient, carer, otherNurse, outsider]) expect((await addFeedOrder(who, patientId, order())).ok, who.name).toBe(false);
    expect((await addFeedOrder(doctor, patientId, { ...order(), route: "iv" })).ok).toBe(false);
    for (const bad of [{ product: " " }, { amountMl: 0 }, { times: [] }, { times: ["99:00"] }]) {
      expect((await addFeedOrder(doctor, patientId, { ...order(), ...bad })).ok, JSON.stringify(bad)).toBe(false);
    }
    ok(await addFeedOrder(dietitian, patientId, order()));
  });

  it("shows on the ward's station when due, and counts once as intake when given", async () => {
    const [due] = await stationFeeds(nurse);
    expect(due).toMatchObject({ name: "Pat", product: "Standard formula", amountMl: 250, route: "tube" });
    expect(await stationFeeds(otherNurse)).toEqual([]);
    for (const who of [dietitian, cook, patient, otherNurse]) expect((await giveFeed(who, due.orderId, due.date, due.time, 200)).ok, who.name).toBe(false);
    ok(await giveFeed(nurse, due.orderId, due.date, due.time, 200));
    expect((await giveFeed(doctor, due.orderId, due.date, due.time, 200)).ok).toBe(false);
    expect(await stationFeeds(nurse)).toEqual([]);
    expect((await getFeeding(nurse, patientId))!.today).toEqual({ in: 200, out: 0 });
  });

  it("can be stopped", async () => {
    const [o] = (await getFeeding(doctor, patientId))!.orders;
    for (const who of [cook, patient, otherNurse]) expect((await stopFeedOrder(who, o.id)).ok, who.name).toBe(false);
    ok(await stopFeedOrder(nurse, o.id));
    expect((await getFeeding(doctor, patientId))!.orders).toEqual([]);
  });
});

describe("intake and output", () => {
  it("is recorded by nurses and doctors and totalled", async () => {
    for (const who of [dietitian, cook, patient, carer, otherNurse, outsider]) {
      expect((await recordFluid(who, patientId, { direction: "in", category: "drink", amountMl: 100 })).ok, who.name).toBe(false);
    }
    for (const bad of [{ direction: "up" }, { category: "urine" }, { amountMl: 0 }, { amountMl: 9999 }]) {
      expect((await recordFluid(nurse, patientId, { direction: "in", category: "drink", amountMl: 100, ...bad })).ok, JSON.stringify(bad)).toBe(false);
    }
    ok(await recordFluid(nurse, patientId, { direction: "in", category: "drink", amountMl: 300 }));
    ok(await recordFluid(doctor, patientId, { direction: "out", category: "urine", amountMl: 400 }));
    const chart = (await getFeeding(dietitian, patientId))!;
    expect(chart.today).toEqual({ in: 500, out: 400 });
    expect(chart.last24).toEqual({ in: 500, out: 400 });
    for (const who of [cook, patient, carer, otherNurse, outsider]) expect(await getFeeding(who, patientId), who.name).toBeNull();
  });

  it("is never edited: a mistake is struck out and stays visible", async () => {
    const entry = (await getFeeding(nurse, patientId))!.entries.find((e) => e.category === "drink")!;
    expect((await strikeFluid(nurse, entry.id, " ")).ok).toBe(false);
    expect((await strikeFluid(dietitian, entry.id, "x")).ok).toBe(false);
    ok(await strikeFluid(nurse, entry.id, "Wrong patient"));
    const chart = (await getFeeding(nurse, patientId))!;
    expect(chart.today.in).toBe(200);
    expect(chart.entries.find((e) => e.id === entry.id)).toMatchObject({ struck: "Wrong patient" });
  });
});

describe("vital signs", () => {
  it("need a real reading, from a nurse or doctor", async () => {
    for (const who of [dietitian, cook, patient, otherNurse, outsider]) expect((await recordVitals(who, patientId, { pulse: 80 })).ok, who.name).toBe(false);
    for (const bad of [{}, { pulse: 900 }, { temp: 3 }, { sys: 120, dia: 200 }, { nonsense: 1 }]) {
      expect((await recordVitals(nurse, patientId, bad)).ok, JSON.stringify(bad)).toBe(false);
    }
  });

  it("have no limits until the team types them", async () => {
    ok(await recordVitals(nurse, patientId, { temp: 39.5, sys: 180, dia: 100 }));
    const chart = (await getVitals(nurse, patientId))!;
    expect(chart.plan).toBeNull();
    expect(chart.rows[0].breaches).toEqual([]);
    expect(await openVitalAlerts(nurse)).toEqual([]);
  });

  it("alert the ward and care team when a limit is crossed, until seen", async () => {
    for (const who of [dietitian, cook, patient, otherNurse]) {
      expect((await setVitalPlan(who, patientId, { temp: { max: 38 } }, 60)).ok, who.name).toBe(false);
    }
    expect((await setVitalPlan(doctor, patientId, { temp: { min: 39, max: 38 } }, 60)).ok).toBe(false);
    ok(await setVitalPlan(doctor, patientId, { temp: { max: 38 }, sys: { min: 90, max: 140 } }, 60));
    ok(await recordVitals(nurse, patientId, { temp: 38.6, sys: 120, dia: 80 }));
    const [alert] = await openVitalAlerts(doctor);
    expect(alert).toMatchObject({ patient: "Pat", breaches: [{ label: "Temperature", value: 38.6, limit: 38, side: "above" }] });
    expect(await openVitalAlerts(otherNurse)).toEqual([]);
    expect((await markVitalSeen(otherNurse, alert.id)).ok).toBe(false);
    ok(await markVitalSeen(nurse, alert.id));
    expect(await openVitalAlerts(doctor)).toEqual([]);
    // Changing the limit later never rewrites what was recorded.
    ok(await setVitalPlan(doctor, patientId, { temp: { max: 40 } }, 60));
    expect((await getVitals(doctor, patientId))!.rows[0].breaches).toHaveLength(1);
  });

  it("flags an overdue check on the station", async () => {
    expect(await stationChecks(nurse)).toEqual([]);
    await db().from("vitals").update({ at: new Date(Date.now() - 2 * 3_600_000).toISOString() }).eq("patient_id", patientId);
    expect(await stationChecks(nurse)).toMatchObject([{ name: "Pat", everyMinutes: 60 }]);
    expect(await stationChecks(otherNurse)).toEqual([]);
  });
});

describe("consultations", () => {
  let id: string;
  const later = () => new Date(Date.now() + 2 * 86_400_000).toISOString();

  it("are asked for by the patient or caregiver", async () => {
    for (const who of [doctor, nurse, dietitian, cook, outsider]) expect((await requestConsultation(who, patientId, "Diet", "May I?")).ok, who.name).toBe(false);
    expect((await requestConsultation(patient, patientId, "Diet", " ")).ok).toBe(false);
    id = ok(await requestConsultation(carer, patientId, "Food choices", "Can he have mango?")).id;
    expect(await listConsultations(dietitian)).toMatchObject([{ id, patient: "Pat", status: "requested" }]);
    expect(await listConsultations(outsider)).toEqual([]);
    expect(await listConsultations(cook)).toEqual([]);
  });

  it("are answered by a dietitian, who offers times with a meeting link", async () => {
    for (const who of [doctor, nurse, patient]) expect((await replyConsultation(who, id, "x")).ok, who.name).toBe(false);
    ok(await replyConsultation(dietitian, id, "Half a cup is fine."));
    expect((await offerConsultTimes(dietitian, id, [later()], "http://not-secure.example")).ok).toBe(false);
    ok(await offerConsultTimes(dietitian, id, [later()], "https://meet.example/abc"));
    const [mine] = await listConsultations(carer);
    expect(mine).toMatchObject({ status: "offered", reply: "Half a cup is fine." });
    expect((await pickConsultTime(dietitian, id, mine.times[0])).ok).toBe(false);
    ok(await pickConsultTime(carer, id, mine.times[0]));
    expect((await listConsultations(patient))[0]).toMatchObject({ status: "booked", meetingUrl: "https://meet.example/abc" });
    ok(await closeConsultation(dietitian, id));
  });
});

describe("passing on a question", () => {
  it("sends a group message to the right doctor or dietitian until answered", async () => {
    const group = `g_${patientId}`;
    ok(await sendMessage(carer, group, "He feels dizzy after lunch."));
    const message = (await getThread(nurse, group))!.messages.at(-1)!;
    expect((await escalationTargets(nurse, patientId)).map((t) => t.name).sort()).toEqual(["Diet", "Dr a"]);
    for (const who of [patient, carer, cook, otherNurse, outsider]) expect((await passOn(who, message.id, doctor.accountId)).ok, who.name).toBe(false);
    expect((await passOn(nurse, message.id, otherNurse.accountId)).ok).toBe(false);
    ok(await passOn(nurse, message.id, doctor.accountId));
    const [e] = await listEscalations(doctor);
    expect(e).toMatchObject({ patient: "Pat", body: "He feels dizzy after lunch.", by: "Nurse" });
    expect((await markAnswered(nurse, e.id)).ok).toBe(false);
    ok(await markAnswered(doctor, e.id));
    expect(await listEscalations(doctor)).toEqual([]);
  });

  it("lets a dietitian on the patient be reached in private", async () => {
    expect(await getPatient(dietitian, patientId)).not.toBeNull();
    expect((await listThreads(carer)).map((t) => t.title)).toContain("Diet");
  });
});

describe("the database itself", () => {
  it("gives the public key nothing", async () => {
    const anyone = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!);
    for (const table of ["feed_orders", "fluids", "vitals", "vital_plans", "consultations", "escalations"]) {
      expect((await anyone.from(table).select("*").limit(1)).data?.length ?? 0, table).toBe(0);
    }
    expect(manilaDate()).toMatch(/^\d{4}/);
  });
});
