import type { Role } from "./types";

export const isStaff = (role: Role) => role === "doctor" || role === "nurse";

/** Doctors may add anyone; nurses may add patients and caregivers; nobody else adds people. */
export const canAdd = (by: Role, target: Role) =>
  by === "doctor" || (by === "nurse" && (target === "patient" || target === "caregiver"));

export const ROLE_LABEL: Record<Role, string> = { doctor: "Doctor", nurse: "Nurse", patient: "Patient", caregiver: "Caregiver" };

export const HOME: Record<Role, string> = { doctor: "/patients", nurse: "/patients", patient: "/today", caregiver: "/today" };
