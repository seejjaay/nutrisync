import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { manilaDate } from "@/lib/age";
import { acceptInvite, createInvite, createSession, demoAccounts, demoSignIn, peekInvite, resetDemo, signInWithPassword, viewerFromToken } from "@/lib/auth";
import { db } from "@/lib/db";
import { addCaregiver, addPatient, addStaff, getPatient, listPatients, listStaff } from "@/lib/people";
import type { Viewer } from "@/lib/types";

// These run against the real database. Everything they make is deleted afterwards.
const run = `t${Date.now().toString(36)}`;
const email = (who: string) => `${who}.${run}@test.invalid`;
const clinics: string[] = [];
const attempted: string[] = [];
const PASSWORD = "correct-horse-battery";

async function newClinic(tag: string) {
  const clinic = await db().from("clinics").insert({ kind: "real", name: `Test ${tag} ${run}` }).select("id").single();
  if (clinic.error) throw new Error(clinic.error.message);
  clinics.push(clinic.data.id);
  const account = await db().from("accounts")
    .insert({ clinic_id: clinic.data.id, kind: "real", role: "doctor", name: `Dr ${tag}`, email: email(`doc-${tag}`) })
    .select("id").single();
  if (account.error) throw new Error(account.error.message);
  return asViewer(account.data.id);
}

async function asViewer(accountId: string): Promise<Viewer> {
  const viewer = await viewerFromToken("real", await createSession(accountId));
  if (!viewer) throw new Error("no viewer");
  return viewer;
}

function ok<T>(result: ({ ok: true } & T) | { ok: false; error: string }) {
  if (!result.ok) throw new Error(result.error);
  return result;
}

const adult = (who: string) => ({ name: `Patient ${who}`, email: email(who), birthDate: "1964-03-01", foodAllergies: [], medicineAllergies: "" });

async function demoVisitor(persona: string) {
  const signedIn = await demoSignIn(persona);
  if (!signedIn) throw new Error("demo sign-in failed");
  const viewer = await viewerFromToken("demo", signedIn.token);
  if (!viewer) throw new Error("no demo viewer");
  clinics.push(viewer.clinicId);
  return { token: signedIn.token, viewer };
}

let docA: Viewer;
let docB: Viewer;
let patientA: string;
let patientB: string;

beforeAll(async () => {
  docA = await newClinic("a");
  docB = await newClinic("b");
  patientA = ok(await addPatient(docA, adult("pa"))).id;
  patientB = ok(await addPatient(docB, adult("pb"))).id;
});

afterAll(async () => {
  if (clinics.length) await db().from("clinics").delete().in("id", clinics);
  if (attempted.length) await db().from("login_attempts").delete().in("key", attempted);
});

describe("real and demo stay apart", () => {
  it("rejects a real session in demo mode and a demo session in real mode", async () => {
    const real = await createSession(docA.accountId);
    const demo = await demoVisitor("dr-reyes");
    expect(await viewerFromToken("demo", real)).toBeNull();
    expect(await viewerFromToken("real", demo.token)).toBeNull();
    expect((await viewerFromToken("real", real))?.accountId).toBe(docA.accountId);
  });

  it("rejects a missing, made-up or expired session", async () => {
    expect(await viewerFromToken("real", undefined)).toBeNull();
    expect(await viewerFromToken("real", "made-up")).toBeNull();
    const token = await createSession(docA.accountId);
    await db().from("sessions").update({ expires_at: new Date(Date.now() - 1000).toISOString() }).eq("account_id", docA.accountId);
    expect(await viewerFromToken("real", token)).toBeNull();
  });

  it("gives each demo visitor a private copy", async () => {
    const one = await demoVisitor("dr-reyes");
    const two = await demoVisitor("dr-reyes");
    expect(one.viewer.clinicId).not.toBe(two.viewer.clinicId);
    const theirs = await listPatients(two.viewer);
    expect(theirs.map((p) => p.name).sort()).toEqual(["Miko Aquino", "Rosa Dela Cruz"]);
    expect(await getPatient(one.viewer, theirs[0].id)).toBeNull();
  });

  it("never one-taps into a real account or another visitor's copy", async () => {
    const mine = await demoVisitor("nurse-carla");
    const other = await demoVisitor("nurse-carla");
    expect(await demoSignIn(docA.accountId)).toBeNull();
    expect(await demoSignIn(docA.accountId, mine.token)).toBeNull();
    expect(await demoSignIn(other.viewer.accountId, mine.token)).toBeNull();
  });

  it("lists only the visitor's own copy on the account picker", async () => {
    const mine = await demoVisitor("dr-reyes");
    ok(await addPatient(mine.viewer, { ...adult("demo-picker"), email: "" }));
    const theirs = await demoVisitor("dr-reyes");
    expect((await demoAccounts(mine.token)).map((a) => a.name)).toContain("Patient demo-picker");
    expect((await demoAccounts(theirs.token)).map((a) => a.name)).not.toContain("Patient demo-picker");
    expect((await demoAccounts(undefined)).map((a) => a.pick)).toContain("rosa");
  });

  it("switches account inside the same copy", async () => {
    const mine = await demoVisitor("dr-reyes");
    const switched = await demoSignIn("rosa", mine.token);
    const rosa = await viewerFromToken("demo", switched?.token);
    expect(rosa?.clinicId).toBe(mine.viewer.clinicId);
    expect(rosa?.role).toBe("patient");
  });

  it("resets to a fresh copy and ends the old session", async () => {
    const mine = await demoVisitor("dr-reyes");
    ok(await addPatient(mine.viewer, { ...adult("demo-new"), email: "" }));
    const fresh = await resetDemo(mine.viewer);
    const viewer = await viewerFromToken("demo", fresh.token);
    clinics.push(viewer!.clinicId);
    expect(await viewerFromToken("demo", mine.token)).toBeNull();
    expect((await listPatients(viewer!)).length).toBe(2);
  });

  it("refuses to reset a real clinic", async () => {
    await expect(resetDemo(docA)).rejects.toThrow();
    expect(await getPatient(docA, patientA)).not.toBeNull();
  });

  it("refuses one-tap sign-in when demo mode is off", async () => {
    process.env.DEMO_ENABLED = "false";
    try {
      expect(await demoSignIn("dr-reyes")).toBeNull();
    } finally {
      process.env.DEMO_ENABLED = "true";
    }
  });
});

describe("one clinic cannot reach another", () => {
  it("cannot list or open its patients", async () => {
    expect((await listPatients(docA)).map((p) => p.id)).toEqual([patientA]);
    expect(await getPatient(docA, patientB)).toBeNull();
    expect((await listStaff(docA)).map((s) => s.id)).toEqual([docA.accountId]);
  });

  it("cannot invite its people or add a caregiver to its patient", async () => {
    expect((await createInvite(docA, patientB)).ok).toBe(false);
    expect((await addCaregiver(docA, patientB, { name: "X", email: email("x"), relation: "Son" })).ok).toBe(false);
  });

  it("cannot be linked across clinics even by the database", async () => {
    const link = await db().from("care_team").insert({ patient_id: patientB, staff_id: docA.accountId, clinic_id: docA.clinicId });
    expect(link.error).not.toBeNull();
  });
});

describe("inside a clinic", () => {
  it("hides a patient from staff who are not on their care team", async () => {
    const nurse = await asViewer(ok(await addStaff(docA, { name: "Nurse N", email: email("nurse"), role: "nurse" })).id);
    expect(await listPatients(nurse)).toEqual([]);
    expect(await getPatient(nurse, patientA)).toBeNull();
    expect((await createInvite(nurse, patientA)).ok).toBe(false);
  });

  it("shows a patient only themself and a caregiver only their own patient", async () => {
    const otherPatient = ok(await addPatient(docA, adult("pa2"))).id;
    const carerId = ok(await addCaregiver(docA, patientA, { name: "Carer", email: email("carer"), relation: "Daughter" })).id;
    const patient = await asViewer(patientA);
    const carer = await asViewer(carerId);
    expect((await listPatients(patient)).map((p) => p.id)).toEqual([patientA]);
    expect((await listPatients(carer)).map((p) => p.id)).toEqual([patientA]);
    expect(await getPatient(patient, otherPatient)).toBeNull();
    expect(await getPatient(carer, otherPatient)).toBeNull();
  });

  it("lets patients and caregivers add or invite no one", async () => {
    const patient = await asViewer(patientA);
    expect((await addPatient(patient, adult("no1"))).ok).toBe(false);
    expect((await addStaff(patient, { name: "No", email: email("no2"), role: "nurse" })).ok).toBe(false);
    expect((await addCaregiver(patient, patientA, { name: "No", email: email("no3"), relation: "Son" })).ok).toBe(false);
    expect((await createInvite(patient, patientA)).ok).toBe(false);
  });

  it("lets a nurse add patients but not doctors or nurses", async () => {
    const nurse = await asViewer(ok(await addStaff(docA, { name: "Nurse M", email: email("nurse2"), role: "nurse" })).id);
    expect((await addStaff(nurse, { name: "Dr No", email: email("no4"), role: "doctor" })).ok).toBe(false);
    expect((await createInvite(nurse, docA.accountId)).ok).toBe(false);
    const own = ok(await addPatient(nurse, adult("pa3"))).id;
    expect(await getPatient(nurse, own)).not.toBeNull();
    expect((await createInvite(nurse, own)).ok).toBe(true);
  });

  it("asks adults for an email but not children", async () => {
    expect((await addPatient(docA, { ...adult("e1"), email: "" })).ok).toBe(false);
    const child = await addPatient(docA, { ...adult("e2"), email: "", birthDate: `${Number(manilaDate().slice(0, 4)) - 9}-01-01` });
    expect(child.ok).toBe(true);
  });
});

describe("invites", () => {
  async function invited(who: string) {
    const id = ok(await addPatient(docA, adult(who))).id;
    return { id, token: ok(await createInvite(docA, id)).token };
  }

  it("is not used up by opening it, and works once", async () => {
    const { token } = await invited("i1");
    expect((await peekInvite("real", token))?.email).toBe(email("i1"));
    expect((await peekInvite("real", token))?.email).toBe(email("i1"));
    expect((await acceptInvite("real", token, PASSWORD)).ok).toBe(true);
    expect(await peekInvite("real", token)).toBeNull();
    expect((await acceptInvite("real", token, PASSWORD)).ok).toBe(false);
  });

  it("stops working after it expires", async () => {
    const { id, token } = await invited("i2");
    await db().from("invites").update({ expires_at: new Date(Date.now() - 1000).toISOString() }).eq("account_id", id);
    expect(await peekInvite("real", token)).toBeNull();
    expect((await acceptInvite("real", token, PASSWORD)).ok).toBe(false);
  });

  it("is refused in the other mode", async () => {
    const { token } = await invited("i3");
    expect(await peekInvite("demo", token)).toBeNull();
    expect((await acceptInvite("demo", token, null)).ok).toBe(false);
    expect(await peekInvite("real", token)).not.toBeNull();
  });

  it("refuses a short password without using the link up", async () => {
    const { token } = await invited("i4");
    expect((await acceptInvite("real", token, "short")).ok).toBe(false);
    expect(await peekInvite("real", token)).not.toBeNull();
  });

  it("ends existing sessions when used to reset a password", async () => {
    const { id, token } = await invited("i5");
    ok(await acceptInvite("real", token, PASSWORD));
    const old = await createSession(id);
    const reset = ok(await createInvite(docA, id)).token;
    ok(await acceptInvite("real", reset, `${PASSWORD}-2`));
    expect(await viewerFromToken("real", old)).toBeNull();
  });
});

describe("passwords", () => {
  async function withPassword(who: string) {
    const id = ok(await addPatient(docA, adult(who))).id;
    ok(await acceptInvite("real", ok(await createInvite(docA, id)).token, PASSWORD));
    return email(who);
  }
  const attempt = async (address: string, password: string) => {
    attempted.push((await import("@/lib/auth")).attemptKey(address));
    return signInWithPassword(address, password);
  };

  it("signs in with the right password, whatever the capitals in the email", async () => {
    const address = await withPassword("p1");
    const result = await attempt(address.toUpperCase(), PASSWORD);
    expect(result.ok).toBe(true);
  });

  it("answers a wrong email and a wrong password the same way", async () => {
    const address = await withPassword("p2");
    const wrongPassword = await attempt(address, "not-the-password");
    const wrongEmail = await attempt(email("nobody"), "not-the-password");
    expect(wrongPassword).toEqual(wrongEmail);
    expect(wrongPassword.ok).toBe(false);
  });

  it("stops listening after five wrong tries, even to the right password", async () => {
    const address = await withPassword("p3");
    for (let i = 0; i < 5; i++) await attempt(address, "not-the-password");
    expect((await attempt(address, PASSWORD)).ok).toBe(false);
  });
});

describe("the database itself", () => {
  it("gives the public key nothing", async () => {
    const anyone = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!);
    for (const table of ["clinics", "accounts", "patients", "care_team", "caregivers", "sessions", "invites", "login_attempts", "audit"]) {
      const { data, error } = await anyone.from(table).select("*").limit(1);
      expect(error ?? data?.length === 0, table).toBeTruthy();
      expect(data?.length ?? 0, table).toBe(0);
    }
    const call = await anyone.rpc("record_login_attempt", { p_key: "x", p_window_minutes: 1 });
    expect(call.error).not.toBeNull();
  });
});
