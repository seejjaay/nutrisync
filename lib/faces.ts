// Which picture stands for someone. Accounts record no gender, so only the made-up sample
// people are matched by name; everyone else gets their role's picture.
import type { Look } from "@/components/characters";

export type Face = Look | "man";

const WOMEN_DOCTORS = ["Dr. Elena Reyes", "Dr. Anna Sy"];
const MEN = ["Ben Cruz, RN", "Andres Bautista", "Noel Garcia", "Ramon Aquino"];

export function faceFor(look: Look, name?: string): Face {
  // There is no woman doctor among the pictures; the one in a white coat stands in.
  if (look === "doctor" && WOMEN_DOCTORS.includes(name ?? "")) return "dietitian";
  if (!MEN.includes(name ?? "")) return look;
  if (look === "nurse") return "doctor";
  return look === "patient" || look === "caregiver" ? "man" : look;
}
