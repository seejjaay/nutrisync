import type { Mode } from "./mode";

export type Role = "doctor" | "nurse" | "patient" | "caregiver";

/** Who is asking. Built only from a session, never from anything the browser can choose. */
export type Viewer = {
  accountId: string;
  clinicId: string;
  kind: Mode;
  role: Role;
  name: string;
  email: string | null;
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

export type Person = { id: string; name: string; role: Role; email: string | null; hasPassword: boolean };

export type PatientDetail = Patient & {
  careTeam: Person[];
  caregivers: (Person & { relation: string })[];
};

export type Failed = { ok: false; error: string };
export type Result<T = object> = ({ ok: true } & T) | Failed;
