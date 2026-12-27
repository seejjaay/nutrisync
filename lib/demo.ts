import "server-only";
import { manilaDate } from "./age";
import { db, rows } from "./db";
import { seedChat } from "./demo-chat";
import { seedHistory } from "./demo-history";
import { seedHospital } from "./demo-hospital";
import { sampleRoutines } from "./demo-routines";
import type { Role } from "./types";

/** The sample people every demo copy starts with. All fictional. */
export const DEMO_PEOPLE: { persona: string; name: string; role: Role; ward?: string }[] = [
  { persona: "dr-reyes", name: "Dr. Elena Reyes", role: "doctor" },
  { persona: "nurse-carla", name: "Carla Mendoza, RN", role: "nurse" },
  { persona: "rosa", name: "Rosa Dela Cruz", role: "patient" },
  { persona: "liza", name: "Liza Dela Cruz", role: "caregiver" },
  { persona: "miko", name: "Miko Aquino", role: "patient" },
  { persona: "ramon", name: "Ramon Aquino", role: "caregiver" },
  { persona: "dr-villanueva", name: "Dr. Marco Villanueva", role: "doctor" },
  { persona: "dr-sy", name: "Dr. Anna Sy", role: "doctor" },
  { persona: "nurse-joy", name: "Joy Santos, RN", role: "nurse", ward: "Ward 3A" },
  { persona: "nurse-ben", name: "Ben Cruz, RN", role: "nurse", ward: "Ward 3B" },
  { persona: "dietitian", name: "Maria Lim, RND", role: "dietitian" },
  { persona: "kitchen", name: "Dante Ramos", role: "kitchen" },
  { persona: "teresa", name: "Teresa Navarro", role: "patient" },
  { persona: "andres", name: "Andres Bautista", role: "patient" },
  { persona: "grace", name: "Grace Tolentino", role: "patient" },
  { persona: "noel", name: "Noel Garcia", role: "patient" },
];

const KEEP_DAYS = 14;

/** A birth date this many years ago, a few months back so the age is stable during a visit. */
function born(age: number) {
  const today = new Date(`${manilaDate()}T00:00:00Z`);
  today.setUTCFullYear(today.getUTCFullYear() - age);
  today.setUTCMonth(today.getUTCMonth() - 3);
  return today.toISOString().slice(0, 10);
}

/** Makes a private copy of the sample clinic and returns its id. */
export async function seedDemo(): Promise<string> {
  const cutoff = new Date(Date.now() - KEEP_DAYS * 86_400_000).toISOString();
  rows(await db().from("clinics").delete().eq("kind", "demo").lt("created_at", cutoff));

  const clinic = rows(await db().from("clinics").insert({ kind: "demo", name: "Sample Clinic" }).select("id").single());
  const clinic_id: string = clinic.id;

  const accounts = rows(await db().from("accounts")
    .insert(DEMO_PEOPLE.map(({ persona, name, role }) => ({ clinic_id, kind: "demo", persona, name, role })))
    .select("id, persona"));
  const id = (persona: string) => accounts.find((a) => a.persona === persona)!.id as string;

  rows(await db().from("patients").insert([
    { id: id("rosa"), clinic_id, birth_date: born(62), food_allergies: [], medicine_allergies: "Penicillin" },
    { id: id("miko"), clinic_id, birth_date: born(9), food_allergies: ["peanut"], medicine_allergies: "" },
  ]));
  rows(await db().from("care_team").insert(
    ["rosa", "miko"].flatMap((patient) =>
      ["dr-reyes", "nurse-carla"].map((staff) => ({ patient_id: id(patient), staff_id: id(staff), clinic_id }))),
  ));
  rows(await db().from("caregivers").insert([
    { patient_id: id("rosa"), caregiver_id: id("liza"), clinic_id, relation: "Daughter" },
    { patient_id: id("miko"), caregiver_id: id("ramon"), clinic_id, relation: "Father" },
  ]));
  // Published a week ago, so there is history to look back on.
  const published_at = new Date(`${manilaDate(new Date(Date.now() - 7 * 86_400_000))}T00:00:00+08:00`).toISOString();
  const by = DEMO_PEOPLE[0].name;
  const sample = sampleRoutines(manilaDate(new Date(published_at)), by);
  const routines = (["rosa", "miko"] as const).map((persona) => ({
    patient_id: id(persona), clinic_id, content: sample[persona],
  }));
  rows(await db().from("routine_drafts").insert(routines.map((r) => ({ ...r, updated_by: id("dr-reyes"), updated_by_name: by }))));
  rows(await db().from("routine_versions").insert(
    routines.map((r) => ({ ...r, version: 1, published_by: id("dr-reyes"), published_by_name: by, published_at })),
  ));
  const marker = (persona: string) => ({ id: id(persona), name: DEMO_PEOPLE.find((p) => p.persona === persona)!.name });
  await seedHistory(clinic_id, {
    rosa: { patientId: id("rosa"), routine: sample.rosa, markers: [marker("rosa"), marker("liza")] },
    miko: { patientId: id("miko"), routine: sample.miko, markers: [marker("ramon")] },
  });
  const who = (persona: string) => ({ ...marker(persona), role: DEMO_PEOPLE.find((p) => p.persona === persona)!.role });
  await seedChat(clinic_id, {
    doctor: who("dr-reyes"), nurse: who("nurse-carla"), rosa: who("rosa"), liza: who("liza"), ramon: who("ramon"), miko: id("miko"),
  });
  // A referral waiting for Rosa's family to pick a time.
  const at = (days: number, time: string) => `${manilaDate(new Date(Date.now() + days * 86_400_000))}T${time}:00+08:00`;
  const name = (persona: string) => DEMO_PEOPLE.find((p) => p.persona === persona)!.name;
  rows(await db().from("referrals").insert({
    clinic_id, patient_id: id("rosa"), from_id: id("dr-reyes"), from_name: name("dr-reyes"),
    to_id: id("dr-villanueva"), to_name: name("dr-villanueva"), status: "offered",
    reason: "A second look at the sugar and blood pressure plan.",
    times: [at(2, "10:00"), at(3, "14:00"), at(5, "09:30")],
  }));
  await seedHospital(clinic_id, Object.fromEntries(DEMO_PEOPLE.map((p) => [p.persona, { id: id(p.persona), name: p.name }])));
  return clinic_id;
}
