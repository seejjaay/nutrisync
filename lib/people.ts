import type { Place } from "./patient-status";
import "server-only";
import { ageOn, isAdult, manilaDate } from "./age";
import { audit } from "./audit";
import { db, rows } from "./db";
import { canAdd, isStaff } from "./rules";
import type { Patient, PatientDetail, Person, Result, Role, StaffMember, Viewer } from "./types";

export type StaffRole = "doctor" | "nurse" | "dietitian" | "kitchen";
export const STAFF_ROLES: StaffRole[] = ["doctor", "nurse", "dietitian", "kitchen"];

const NOT_ALLOWED = { ok: false as const, error: "You don't have access to do that." };

/** Patients seen because of where they are: a nurse's own ward, or for a dietitian the whole hospital. */
async function admittedTo(viewer: Viewer): Promise<string[]> {
  const open = db().from("admissions").select("patient_id").eq("clinic_id", viewer.clinicId).neq("status", "discharged");
  if (viewer.role === "dietitian") return rows(await open).map((r) => r.patient_id as string);
  // ward_id is only set once this ward confirmed the arrival, and moves when the next ward confirms.
  if (viewer.role === "nurse" && viewer.wardId) return rows(await open.eq("ward_id", viewer.wardId)).map((r) => r.patient_id as string);
  return [];
}

/** The patients this person may see. Every other patient lookup goes through this list. */
export async function visibleIds(viewer: Viewer): Promise<string[]> {
  if (viewer.role === "patient") return [viewer.accountId];
  if (viewer.role !== "caregiver" && !isStaff(viewer.role)) return [];
  const [table, column] = viewer.role === "caregiver" ? ["caregivers", "caregiver_id"] : ["care_team", "staff_id"];
  const [linked, admitted] = await Promise.all([
    db().from(table).select("patient_id").eq("clinic_id", viewer.clinicId).eq(column, viewer.accountId),
    admittedTo(viewer),
  ]);
  return [...new Set([...rows(linked).map((r) => r.patient_id as string), ...admitted])];
}

export const canSee = async (viewer: Viewer, patientId: string) => (await visibleIds(viewer)).includes(patientId);

type AccountRow = { id: string; name: string; role: Role; email: string | null; password_hash: string | null };
// Staff and caregivers are adults; patients get their age from their own record.
const person = (a: AccountRow): Person => ({ id: a.id, name: a.name, role: a.role, email: a.email, hasPassword: !!a.password_hash, child: false });

async function accountsById(viewer: Viewer, ids: string[]): Promise<Person[]> {
  if (!ids.length) return [];
  return rows(await db().from("accounts").select("id, name, role, email, password_hash")
    .eq("clinic_id", viewer.clinicId).in("id", ids).order("name")).map((a) => person(a as AccountRow));
}

export async function listPatients(viewer: Viewer): Promise<Patient[]> {
  const ids = await visibleIds(viewer);
  if (!ids.length) return [];
  const [people, records] = await Promise.all([
    accountsById(viewer, ids),
    db().from("patients").select("id, birth_date, food_allergies, medicine_allergies").eq("clinic_id", viewer.clinicId).in("id", ids),
  ]);
  const byId = new Map(rows(records).map((r) => [r.id as string, r]));
  return people.flatMap((p) => {
    const r = byId.get(p.id);
    if (!r) return [];
    return [{
      id: p.id, name: p.name, email: p.email, hasPassword: p.hasPassword,
      birthDate: r.birth_date, age: ageOn(r.birth_date), foodAllergies: r.food_allergies, medicineAllergies: r.medicine_allergies,
    }];
  });
}

export async function getPatient(viewer: Viewer, patientId: string): Promise<PatientDetail | null> {
  const patient = (await listPatients(viewer)).find((p) => p.id === patientId);
  if (!patient) return null;
  const [team, carers] = await Promise.all([
    db().from("care_team").select("staff_id").eq("clinic_id", viewer.clinicId).eq("patient_id", patientId),
    db().from("caregivers").select("caregiver_id, relation").eq("clinic_id", viewer.clinicId).eq("patient_id", patientId),
  ]);
  const links = rows(carers);
  const [careTeam, caregivers] = await Promise.all([
    accountsById(viewer, rows(team).map((r) => r.staff_id)),
    accountsById(viewer, links.map((r) => r.caregiver_id)),
  ]);
  return {
    ...patient,
    careTeam,
    caregivers: caregivers.map((c) => ({ ...c, relation: links.find((l) => l.caregiver_id === c.id)!.relation })),
  };
}

/** Everyone who works at the viewer's hospital. Only clinical staff may ask. */
export async function listStaff(viewer: Viewer): Promise<StaffMember[]> {
  if (!isStaff(viewer.role)) return [];
  return rows(await db().from("accounts").select("id, name, role, email, password_hash, ward_id")
    .eq("clinic_id", viewer.clinicId).in("role", STAFF_ROLES).order("name"))
    .map((a) => ({ ...person(a as AccountRow), wardId: a.ward_id as string | null }));
}

const clean = (value: string, max: number) => value.trim().replace(/\s+/g, " ").slice(0, max);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function createAccount(viewer: Viewer, input: { name: string; email: string; role: Role }): Promise<Result<{ id: string }>> {
  const name = clean(input.name, 120);
  const email = input.email.trim().toLowerCase();
  if (!name) return { ok: false, error: "Enter a name." };
  if (email && (!EMAIL.test(email) || email.length > 254)) return { ok: false, error: "Check the email address." };
  const { data, error } = await db().from("accounts")
    .insert({ clinic_id: viewer.clinicId, kind: viewer.kind, role: input.role, name, email: email || null })
    .select("id").single();
  if (error?.code === "23505") return { ok: false, error: "That email already has an account." };
  if (error) throw new Error(error.message);
  return { ok: true, id: data.id };
}

export async function addStaff(viewer: Viewer, input: { name: string; email: string; role: StaffRole }): Promise<Result<{ id: string }>> {
  if (!STAFF_ROLES.includes(input.role) || !canAdd(viewer.role, input.role)) return NOT_ALLOWED;
  if (viewer.kind === "real" && !input.email.trim()) return { ok: false, error: "Enter an email to sign in with." };
  const account = await createAccount(viewer, input);
  if (account.ok) await audit(viewer, "staff added", null, input.role);
  return account;
}

export async function addPatient(viewer: Viewer, input: {
  name: string; email: string; birthDate: string; foodAllergies: string[]; medicineAllergies: string;
}): Promise<Result<{ id: string }>> {
  if (!canAdd(viewer.role, "patient")) return NOT_ALLOWED;
  const birth = input.birthDate;
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(birth) && !Number.isNaN(Date.parse(birth)) && birth > "1900-01-01" && birth <= manilaDate();
  if (!valid) return { ok: false, error: "Enter a date of birth." };
  if (viewer.kind === "real" && !input.email.trim() && isAdult(birth))
    return { ok: false, error: "Enter an email for an adult patient." };

  const account = await createAccount(viewer, { name: input.name, email: input.email, role: "patient" });
  if (!account.ok) return account;
  const record = await db().from("patients").insert({
    id: account.id, clinic_id: viewer.clinicId, birth_date: birth,
    food_allergies: [...new Set(input.foodAllergies.map((a) => clean(a, 40).toLowerCase()).filter(Boolean))],
    medicine_allergies: clean(input.medicineAllergies, 500),
  });
  const team = record.error ? record : await db().from("care_team")
    .insert({ patient_id: account.id, staff_id: viewer.accountId, clinic_id: viewer.clinicId });
  if (team.error) {
    await db().from("accounts").delete().eq("id", account.id);
    throw new Error(team.error.message);
  }
  await audit(viewer, "patient added", account.id);
  return account;
}

export async function addCaregiver(viewer: Viewer, patientId: string, input: {
  name: string; email: string; relation: string;
}): Promise<Result<{ id: string }>> {
  if (!canAdd(viewer.role, "caregiver") || !(await canSee(viewer, patientId))) return NOT_ALLOWED;
  const relation = clean(input.relation, 40);
  if (!relation) return { ok: false, error: "Say how they are related." };
  if (viewer.kind === "real" && !input.email.trim()) return { ok: false, error: "Enter an email to sign in with." };
  const account = await createAccount(viewer, { name: input.name, email: input.email, role: "caregiver" });
  if (!account.ok) return account;
  const link = await db().from("caregivers")
    .insert({ patient_id: patientId, caregiver_id: account.id, clinic_id: viewer.clinicId, relation });
  if (link.error) {
    await db().from("accounts").delete().eq("id", account.id);
    throw new Error(link.error.message);
  }
  await audit(viewer, "caregiver added", patientId);
  return account;
}

/** Puts another doctor, nurse or dietitian on a patient's care team. Never the kitchen. */
export async function addToCareTeam(viewer: Viewer, patientId: string, staffId: string): Promise<Result> {
  if (!isStaff(viewer.role) || !(await canSee(viewer, patientId))) return NOT_ALLOWED;
  if (!(await listStaff(viewer)).some((s) => s.id === staffId && isStaff(s.role))) return NOT_ALLOWED;
  rows(await db().from("care_team").upsert({ patient_id: patientId, staff_id: staffId, clinic_id: viewer.clinicId }));
  await audit(viewer, "care team changed", patientId);
  return { ok: true };
}

export async function foodAllergiesOf(viewer: Viewer, patientId: string): Promise<string[]> {
  const [record] = rows(await db().from("patients").select("food_allergies").eq("clinic_id", viewer.clinicId).eq("id", patientId));
  return record?.food_allergies ?? [];
}

/** Food and medicine allergies can be corrected at any time by clinical staff. */
export async function updateAllergies(viewer: Viewer, patientId: string, food: string[], medicine: string): Promise<Result> {
  if (!isStaff(viewer.role) || !(await canSee(viewer, patientId))) return NOT_ALLOWED;
  rows(await db().from("patients").update({
    food_allergies: [...new Set(food.map((a) => clean(a, 40).toLowerCase()).filter(Boolean))],
    medicine_allergies: clean(medicine, 500),
  }).eq("clinic_id", viewer.clinicId).eq("id", patientId));
  await audit(viewer, "allergies changed", patientId);
  return { ok: true };
}

/** "Ward 3A, room 302" for each of the viewer's patients who is admitted. */
export async function wardPlaces(viewer: Viewer): Promise<Map<string, Place>> {
  const ids = await visibleIds(viewer);
  if (!ids.length) return new Map();
  const [stays, wards] = await Promise.all([
    db().from("admissions").select("patient_id, ward_id, next_ward_id, room, next_room, status").eq("clinic_id", viewer.clinicId).in("patient_id", ids).neq("status", "discharged"),
    db().from("wards").select("id, name").eq("clinic_id", viewer.clinicId),
  ]);
  const name = (id: string | null) => rows(wards).find((w) => w.id === id)?.name ?? "";
  return new Map(rows(stays).map((s) => {
    const coming = s.status === "expected";
    return [s.patient_id, { ward: name(coming ? s.next_ward_id : s.ward_id), room: (coming ? s.next_room : s.room) ?? "", coming }];
  }));
}
