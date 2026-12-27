// A few made-up messages, so a demo copy has a conversation to read.
import { db, rows } from "./db";
import type { Role } from "./types";

type Who = { id: string; name: string; role: Role };

export async function seedChat(clinicId: string, people: { doctor: Who; nurse: Who; rosa: Who; liza: Who; ramon: Who; miko: string }) {
  // A question from the family, already passed on to the doctor by the nurse.
  const { doctor, nurse, rosa, liza, ramon, miko } = people;
  const at = (hoursAgo: number) => new Date(Date.now() - hoursAgo * 3_600_000).toISOString();
  const say = (patient: string, thread: string, who: Who, hoursAgo: number, body: string) => ({
    clinic_id: clinicId, patient_id: patient, thread, sender_id: who.id, sender_name: who.name, sender_role: who.role,
    body, created_at: at(hoursAgo),
  });
  rows(await db().from("messages").insert([
    say(rosa.id, `g_${rosa.id}`, nurse, 30, "Hi Rosa and Liza. The new routine is up. Tell us if anything is hard to find."),
    say(rosa.id, `g_${rosa.id}`, liza, 28, "Thank you! We bought the oatmeal and brown rice already."),
    say(rosa.id, `g_${rosa.id}`, rosa, 27, "The malunggay is from our own yard."),
    say(rosa.id, `g_${rosa.id}`, doctor, 5, "Good to hear. Please bring your medicine list to the next visit."),
    say(rosa.id, `p_${rosa.id}_${doctor.id}_${liza.id}`, liza, 20, "Doctor, can we move Mama’s check-up to Friday afternoon?"),
    say(rosa.id, `p_${rosa.id}_${doctor.id}_${liza.id}`, doctor, 18, "Friday at 3 PM works. Keep to the routine until then."),
    say(miko, `g_${miko}`, ramon, 26, "Miko eats lunch at school. I will pack it the night before."),
    say(miko, `g_${miko}`, nurse, 25, "Great. Please tell the teacher about the peanut allergy too."),
  ]));

  const [question] = rows(await db().from("messages").insert(
    say(rosa.id, `g_${rosa.id}`, liza, 2, "Can Mama have mango as a snack, or is it too sweet?"),
  ).select("id"));
  rows(await db().from("escalations").insert({
    clinic_id: clinicId, patient_id: rosa.id, message_id: question.id, to_id: doctor.id, to_name: doctor.name, by_name: nurse.name,
  }));
  rows(await db().from("consultations").insert({
    clinic_id: clinicId, patient_id: rosa.id, requested_by: liza.id, requested_by_name: liza.name, topic: "Food choices",
    question: "We live far from the clinic. Could we talk online about which fruits are better for Mama?",
  }));
}
