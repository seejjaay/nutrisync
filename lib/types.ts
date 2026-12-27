import type { Mode } from "./mode";

export type Role = "doctor" | "nurse" | "dietitian" | "kitchen" | "patient" | "caregiver";

/** Who is asking. Built only from a session, never from anything the browser can choose. */
export type Viewer = {
  accountId: string;
  clinicId: string;
  kind: Mode;
  role: Role;
  name: string;
  email: string | null;
  /** A patient under 18. */
  child: boolean;
  /** The nurses' station this nurse works at. */
  wardId: string | null;
};

export type Patient = {
  id: string;
  name: string;
  email: string | null;
  birthDate: string;
  age: number;
  foodAllergies: string[];
  medicineAllergies: string;
  /** False until they have set a password. */
  hasPassword: boolean;
};

export type Person = { id: string; name: string; role: Role; email: string | null; hasPassword: boolean; child: boolean };

/** Someone who works at the hospital, and for a nurse, at which station. */
export type StaffMember = Person & { wardId: string | null };

export type PatientDetail = Patient & {
  careTeam: Person[];
  caregivers: (Person & { relation: string })[];
};

export type Failed = { ok: false; error: string };
export type Result<T = object> = ({ ok: true } & T) | Failed;
