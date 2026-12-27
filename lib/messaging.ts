// Who may talk to whom. Worked out from the care links every time, never stored.
import type { Role } from "./types";

export type ChatPatient = {
  id: string;
  name: string;
  adult: boolean;
  doctors: { id: string; name: string }[];
  caregivers: { id: string; name: string; relation: string }[];
};

export type Thread = {
  key: string;
  kind: "group" | "private";
  patientId: string;
  title: string;
  about: string;
};

export const MAX_MESSAGE = 1000;

export function threadsFor(viewer: { accountId: string; role: Role }, patients: ChatPatient[]): Thread[] {
  if (viewer.role === "kitchen") return [];
  return patients.flatMap((patient) => {
    const isPatient = viewer.role === "patient";
    // No messaging at all for a patient under 18; their caregiver handles it.
    if (isPatient && !patient.adult) return [];

    const group: Thread = {
      key: `g_${patient.id}`, kind: "group", patientId: patient.id,
      title: isPatient ? "My care group" : `${patient.name}’s care group`,
      about: "Care team and family",
    };
    const thread = (doctorId: string, memberId: string, title: string, about: string): Thread =>
      ({ key: `p_${patient.id}_${doctorId}_${memberId}`, kind: "private", patientId: patient.id, title, about });

    if (viewer.role === "nurse") return [group];
    if (viewer.role === "doctor" || viewer.role === "dietitian") {
      const people = [
        ...(patient.adult ? [{ id: patient.id, name: patient.name, about: "Patient" }] : []),
        ...patient.caregivers.map((c) => ({ id: c.id, name: c.name, about: `${patient.name}’s ${c.relation.toLowerCase()}` })),
      ];
      return [group, ...people.map((p) => thread(viewer.accountId, p.id, p.name, p.about))];
    }
    const about = isPatient ? "Private" : `Private, about ${patient.name}`;
    return [group, ...patient.doctors.map((d) => thread(d.id, viewer.accountId, d.name, about))];
  });
}

/** The moment someone born on this date turns 18, in Manila. */
export function adultSince(birthDate: string): string {
  const year = Number(birthDate.slice(0, 4)) + 18;
  const leap = new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1;
  const day = birthDate.slice(5) === "02-29" && !leap ? "03-01" : birthDate.slice(5);
  return new Date(`${year}-${day}T00:00:00+08:00`).toISOString();
}
