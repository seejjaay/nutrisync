import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addWard, admit, confirmArrival, setNurseWard, wardBoard } from "@/lib/admissions";
import { manilaDate } from "@/lib/age";
import { createSession, viewerFromToken } from "@/lib/auth";
import { db } from "@/lib/db";
import { addFeedOrder, getFeeding, giveFeed, stationFeeds } from "@/lib/feeding";
import { stationMeals } from "@/lib/meals";
import { addPatient, addStaff } from "@/lib/people";
import type { Routine } from "@/lib/routine";
import { mark, saveRoutine } from "@/lib/routines";
import type { Viewer } from "@/lib/types";

const run = `n${Date.now().toString(36)}`;
const email = (who: string) => `${who}.${run}@test.invalid`;
let clinicId = "";
const DAY = 86_400_000;
// A night safely ahead of when everything here is set up, so the real time of day doesn't matter.
const first = manilaDate(new Date(Date.now() + DAY));
const second = manilaDate(new Date(Date.now() + 2 * DAY));
const night = (date: string, time: string) => new Date(`${date}T${time}:00+08:00`);
const MED = "00000000-0000-4000-8000-000000000001";

async function asViewer(accountId: string): Promise<Viewer> {
  const viewer = await viewerFromToken("real", await createSession(accountId));
  if (!viewer) throw new Error("no viewer");
  return viewer;
}
function ok<T>(result: ({ ok: true } & T) | { ok: false; error: string }) {
  if (!result.ok) throw new Error(result.error);
  return result;
}

let doctor: Viewer, nurse: Viewer, patientId: string, orderId: string;

beforeAll(async () => {
  clinicId = (await db().from("clinics").insert({ kind: "real", name: `Test night ${run}` }).select("id").single()).data!.id;
  doctor = await asViewer((await db().from("accounts").insert({ clinic_id: clinicId, kind: "real", role: "doctor", name: "Dr N", email: email("doc") }).select("id").single()).data!.id);
  const nurseId = ok(await addStaff(doctor, { name: "Night", email: email("nurse"), role: "nurse" })).id;
  const ward = ok(await addWard(doctor, "A")).id;
  ok(await setNurseWard(doctor, nurseId, ward));
  nurse = await asViewer(nurseId);
  patientId = ok(await addPatient(doctor, { name: "Pat", email: email("pat"), birthDate: "1964-03-01", foodAllergies: [], medicineAllergies: "" })).id;
  ok(await admit(doctor, patientId, ward, "1"));
  ok(await confirmArrival(nurse, (await wardBoard(nurse))!.incoming[0].id));
  const routine: Routine = {
    prescribedBy: "", prescribedOn: "", notes: "", targets: { calories: null, sugarG: null, sodiumMg: null }, feeding: ["tube"],
    items: [{ id: MED, kind: "medicine", name: "Losartan", strength: "50 mg", amount: "1 tablet", times: ["00:10", "23:50"], asNeeded: false, timing: "any", days: [0, 1, 2, 3, 4, 5, 6], start: manilaDate(), end: "", note: "", alternative: null }],
  };
  ok(await saveRoutine(doctor, patientId, 0, routine, true));
  ok(await addFeedOrder(doctor, patientId, { route: "tube", product: "Formula", amountMl: 250, rate: "", times: ["00:10", "23:50"], note: "" }));
  orderId = (await getFeeding(doctor, patientId))!.orders[0].id;
});

afterAll(async () => {
  if (clinicId) await db().from("clinics").delete().eq("id", clinicId);
});

const medicines = async (at: Date) => (await stationMeals(nurse, at))!.medicines.map((m) => `${m.date} ${m.time}`);
const feeds = async (at: Date) => (await stationFeeds(nurse, at)).map((f) => `${f.date} ${f.time}`);

describe("around midnight", () => {
  const before = night(first, "23:40");
  const after = night(second, "00:20");

  it("tells the ward an hour ahead of what is due just after midnight", async () => {
    ok(await mark(nurse, patientId, MED, "00:10", first, before));
    ok(await giveFeed(nurse, orderId, first, "00:10", 250, before));
    expect(await medicines(before)).toEqual([`${first} 23:50`, `${second} 00:10`]);
    expect(await feeds(before)).toEqual([`${first} 23:50`, `${second} 00:10`]);
    expect(await medicines(night(first, "23:05"))).toEqual([`${first} 23:50`]);
    expect(await feeds(night(first, "23:05"))).toEqual([`${first} 23:50`]);
  });

  it("records an early dose or feed against the day it was due", async () => {
    ok(await mark(nurse, patientId, MED, "00:10", second, before));
    ok(await giveFeed(nurse, orderId, second, "00:10", 200, before));
    expect((await giveFeed(nurse, orderId, second, "00:10", 200, before)).ok).toBe(false);
    expect(await medicines(before)).toEqual([`${first} 23:50`]);
    expect(await feeds(before)).toEqual([`${first} 23:50`]);
    const due = (await db().from("logs").select("due_date").eq("patient_id", patientId).eq("due_time", "00:10").order("due_date")).data!;
    expect(due.map((l) => l.due_date)).toEqual([first, second]);
  });

  it("keeps showing what was missed just before midnight, and records it on that day", async () => {
    expect(await medicines(after)).toEqual([`${first} 23:50`]);
    expect(await feeds(after)).toEqual([`${first} 23:50`]);
    const slots = (await getFeeding(nurse, patientId, after))!.orders[0].slots;
    expect(slots.map((s) => `${s.date} ${s.time} ${s.given ? "given" : "open"}`)).toEqual([`${first} 23:50 open`, `${second} 00:10 given`, `${second} 23:50 open`]);
    ok(await mark(nurse, patientId, MED, "23:50", first, after));
    ok(await giveFeed(nurse, orderId, first, "23:50", 250, after));
    expect(await medicines(after)).toEqual([]);
    expect(await feeds(after)).toEqual([]);
  });

  it("refuses any other day", async () => {
    const third = manilaDate(new Date(Date.now() + 3 * DAY));
    for (const date of [third, "2020-01-01", "nonsense"]) {
      expect((await mark(nurse, patientId, MED, "00:10", date, before)).ok, date).toBe(false);
      expect((await giveFeed(nurse, orderId, date, "00:10", 250, before)).ok, date).toBe(false);
    }
    const patient = await asViewer(patientId);
    expect((await mark(patient, patientId, MED, "00:10", second, before)).ok).toBe(false);
  });
});
