import type { Role } from "./types";

/** Clinical staff. The kitchen is not: it only ever sees meal tickets. */
export const CLINICAL: Role[] = ["doctor", "nurse", "dietitian"];
export const isStaff = (role: Role) => CLINICAL.includes(role);

/** Doctors may add anyone; nurses may add patients and caregivers; nobody else adds people. */
export const canAdd = (by: Role, target: Role) =>
  by === "doctor" || (by === "nurse" && (target === "patient" || target === "caregiver"));

export const ROLE_LABEL: Record<Role, string> = { doctor: "Doctor", nurse: "Nurse", dietitian: "Dietitian", kitchen: "Kitchen", patient: "Patient", caregiver: "Caregiver" };

/** Where someone lands. A nurse with a ward starts at their station. */
export const homeFor = (who: { role: Role; wardId?: string | null }) => (who.role === "nurse" && who.wardId ? "/station" : HOME[who.role]);

export const HOME: Record<Role, string> = { doctor: "/patients", nurse: "/patients", dietitian: "/patients", kitchen: "/kitchen", patient: "/today", caregiver: "/today" };
