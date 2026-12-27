import { describe, expect, it } from "vitest";
import { adultSince, threadsFor, type ChatPatient } from "./messaging";

const rosa: ChatPatient = {
  id: "rosa", name: "Rosa", adult: true,
  doctors: [{ id: "doc", name: "Dr. Reyes" }],
  caregivers: [{ id: "liza", name: "Liza", relation: "Daughter" }],
};
const miko: ChatPatient = { ...rosa, id: "miko", name: "Miko", adult: false, caregivers: [{ id: "ramon", name: "Ramon", relation: "Father" }] };
const keys = (accountId: string, role: "doctor" | "nurse" | "dietitian" | "kitchen" | "patient" | "caregiver", patients: ChatPatient[]) =>
  threadsFor({ accountId, role }, patients).map((t) => t.key).sort();

describe("who has which conversations", () => {
  it("gives a doctor the group and a private thread with each adult patient and caregiver", () => {
    expect(keys("doc", "doctor", [rosa, miko])).toEqual(
      ["g_miko", "g_rosa", "p_miko_doc_ramon", "p_rosa_doc_liza", "p_rosa_doc_rosa"]);
  });
  it("gives a dietitian the same as a doctor, and the kitchen nothing", () => {
    expect(keys("diet", "dietitian", [rosa])).toEqual(["g_rosa", "p_rosa_diet_liza", "p_rosa_diet_rosa"]);
    expect(keys("cook", "kitchen", [rosa])).toEqual([]);
  });
  it("gives a nurse the group chats only", () => expect(keys("nurse", "nurse", [rosa, miko])).toEqual(["g_miko", "g_rosa"]));
  it("gives an adult patient the group and their own doctors", () => expect(keys("rosa", "patient", [rosa])).toEqual(["g_rosa", "p_rosa_doc_rosa"]));
  it("gives a patient under 18 nothing", () => expect(keys("miko", "patient", [miko])).toEqual([]));
  it("keeps a caregiver's private thread apart from the patient's", () => {
    expect(keys("liza", "caregiver", [rosa])).toEqual(["g_rosa", "p_rosa_doc_liza"]);
  });
  it("does not let another doctor into someone's private thread", () => {
    const two = { ...rosa, doctors: [...rosa.doctors, { id: "other", name: "Dr. Two" }] };
    expect(keys("other", "doctor", [two])).not.toContain("p_rosa_doc_liza");
  });
});

describe("turning 18", () => {
  it("handles a birthday on February 29, the way age is counted", () => {
    expect(adultSince("2008-02-29")).toBe("2026-02-28T16:00:00.000Z");
  });
  it("opens the group chat from midnight in Manila on the birthday", () => {
    expect(adultSince("2008-12-27")).toBe("2026-12-26T16:00:00.000Z");
  });
});
