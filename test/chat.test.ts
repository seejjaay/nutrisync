import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { manilaDate } from "@/lib/age";
import { createSession, demoSignIn, viewerFromToken } from "@/lib/auth";
import { countUnread, getThread, listThreads, markRead, sendMessage } from "@/lib/chat";
import { db } from "@/lib/db";
import { addCaregiver, addPatient, addStaff } from "@/lib/people";
import type { Viewer } from "@/lib/types";

const run = `c${Date.now().toString(36)}`;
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

let doctor: Viewer, nurse: Viewer, patient: Viewer, carer: Viewer, child: Viewer, outsider: Viewer;
let group: string, mine: string, carers: string, childGroup: string;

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
  const nurseId = ok(await addStaff(doctor, { name: "Nurse N", email: email("nurse"), role: "nurse" })).id;
  const add = async (who: string, birthDate: string) =>
    ok(await addPatient(doctor, { name: who, email: email(who), birthDate, foodAllergies: [], medicineAllergies: "" })).id;
  const patientId = await add("Pat", "1964-03-01");
  const childId = await add("Kid", `${Number(manilaDate().slice(0, 4)) - 9}-01-01`);
  await db().from("care_team").insert([patientId, childId].map((id) => ({ patient_id: id, staff_id: nurseId, clinic_id: doctor.clinicId })));
  const carerId = ok(await addCaregiver(doctor, patientId, { name: "Carer", email: email("carer"), relation: "Son" })).id;
  nurse = await asViewer(nurseId);
  patient = await asViewer(patientId);
  carer = await asViewer(carerId);
  child = await asViewer(childId);
  group = `g_${patientId}`;
  mine = `p_${patientId}_${doctor.accountId}_${patientId}`;
  carers = `p_${patientId}_${doctor.accountId}_${carerId}`;
  childGroup = `g_${childId}`;
});

afterAll(async () => {
  if (clinics.length) await db().from("clinics").delete().in("id", clinics);
});

const bodies = async (who: Viewer, key: string) => (await getThread(who, key))?.messages.map((m) => m.body);

describe("group chat", () => {
  it("is shared by the care team, caregiver and adult patient", async () => {
    ok(await sendMessage(nurse, group, "  Hello everyone  "));
    ok(await sendMessage(carer, group, "Hi"));
    for (const who of [doctor, nurse, patient, carer]) expect(await bodies(who, group), who.name).toEqual(["Hello everyone", "Hi"]);
    expect((await getThread(patient, group))!.messages[0]).toMatchObject({ sender: "Nurse N", role: "nurse", mine: false });
  });
});

describe("private messages", () => {
  it("stay between a doctor and one person", async () => {
    ok(await sendMessage(patient, mine, "Just between us"));
    ok(await sendMessage(carer, carers, "About my mother"));
    expect(await bodies(doctor, mine)).toEqual(["Just between us"]);
    expect(await bodies(doctor, carers)).toEqual(["About my mother"]);
    expect(await getThread(carer, mine)).toBeNull();
    expect(await getThread(patient, carers)).toBeNull();
    expect(await getThread(nurse, mine)).toBeNull();
    expect((await sendMessage(nurse, mine, "Hi")).ok).toBe(false);
  });
});

describe("under 18", () => {
  it("cannot list, open or send anything", async () => {
    ok(await sendMessage(nurse, childGroup, "For the grown-ups"));
    expect(await listThreads(child)).toEqual([]);
    expect(await getThread(child, childGroup)).toBeNull();
    expect((await sendMessage(child, childGroup, "Hi")).ok).toBe(false);
    expect(await countUnread(child)).toBe(0);
  });

  it("shows the group only from the 18th birthday on", async () => {
    // Turns 18 today: yesterday's message stays out, today's is shown.
    const birth = `${Number(manilaDate().slice(0, 4)) - 18}-${manilaDate().slice(5)}`;
    await db().from("patients").update({ birth_date: birth }).eq("id", child.accountId);
    await db().from("messages").update({ created_at: new Date(Date.now() - 2 * 86_400_000).toISOString() }).eq("thread", childGroup);
    ok(await sendMessage(nurse, childGroup, "Happy birthday"));
    expect(await bodies(child, childGroup)).toEqual(["Happy birthday"]);
    expect(await bodies(nurse, childGroup)).toHaveLength(2);
  });
});

describe("outsiders and bad input", () => {
  it("refuses another clinic and made-up threads", async () => {
    for (const key of [group, mine, "g_00000000-0000-4000-8000-000000000000", "nonsense"]) {
      expect(await getThread(outsider, key), key).toBeNull();
      expect((await sendMessage(outsider, key, "Hi")).ok, key).toBe(false);
    }
  });
  it("refuses empty and very long messages", async () => {
    expect((await sendMessage(patient, group, "   ")).ok).toBe(false);
    expect((await sendMessage(patient, group, "x".repeat(1001))).ok).toBe(false);
  });
});

describe("unread", () => {
  it("counts other people's messages until the chat is opened", async () => {
    ok(await sendMessage(nurse, group, "New one"));
    const before = await countUnread(carer);
    expect(before).toBeGreaterThan(0);
    await markRead(carer, group);
    const row = (await listThreads(carer)).find((t) => t.key === group)!;
    expect(row.unread).toBe(0);
    expect(row.last?.body).toBe("New one");
    expect(await countUnread(carer)).toBeLessThan(before);
  });
});

describe("demo copies", () => {
  it("start with a conversation to read", async () => {
    const signedIn = (await demoSignIn("liza"))!;
    const viewer = (await viewerFromToken("demo", signedIn.token))!;
    clinics.push(viewer.clinicId);
    const threads = await listThreads(viewer);
    expect(threads.length).toBe(2);
    expect(threads.every((t) => t.last)).toBe(true);
  });
});

describe("the database itself", () => {
  it("gives the public key no messages", async () => {
    const anyone = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!);
    for (const table of ["messages", "message_reads"]) {
      const { data } = await anyone.from(table).select("*").limit(1);
      expect(data?.length ?? 0, table).toBe(0);
    }
  });
});
