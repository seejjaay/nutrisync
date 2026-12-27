"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import QRCode from "qrcode";
import * as admissions from "@/lib/admissions";
import * as alerts from "@/lib/alerts";
import * as auth from "@/lib/auth";
import * as chat from "@/lib/chat";
import * as consults from "@/lib/consults";
import * as escalations from "@/lib/escalations";
import * as feeding from "@/lib/feeding";
import * as labs from "@/lib/labs";
import { demoEnabled, isMode, path, type Mode } from "@/lib/mode";
import * as meals from "@/lib/meals";
import * as ownFoods from "@/lib/own-foods";
import type { Food } from "@/lib/foods";
import * as people from "@/lib/people";
import * as referrals from "@/lib/referrals";
import * as routines from "@/lib/routines";
import { VITALS } from "@/lib/vital-signs";
import * as vitals from "@/lib/vitals";
import { CLINICAL, homeFor } from "@/lib/rules";
import { clearSession, origin, readToken, requireViewer, setSession, signInPath } from "@/lib/session";

// Every export here can be called by anyone with any arguments, so each one checks the session itself.

export type FormState = { ok?: boolean; error?: string; message?: string; link?: string; qr?: string };

const home = async (mode: Mode, token: string) => {
  const viewer = await auth.viewerFromToken(mode, token);
  return viewer ? homeFor(viewer) : "/";
};

const text = (form: FormData, key: string) => String(form.get(key) ?? "");
const done = (message: string): FormState => {
  revalidatePath("/", "layout");
  return { ok: true, message };
};
const checkMode = (mode: Mode) => {
  if (!isMode(mode)) throw new Error("Unknown mode");
};

export async function signIn(mode: Mode, form: FormData): Promise<FormState> {
  checkMode(mode);
  if (mode !== "real") return { error: "Pick a sample account instead." };
  const result = await auth.signInWithPassword(text(form, "email"), text(form, "password"));
  if (!result.ok) return { error: result.error };
  await auth.endSession(await readToken("real"));
  await setSession("real", result.token);
  redirect(await home("real", result.token));
}

export async function signOut(mode: Mode) {
  checkMode(mode);
  await auth.endSession(await readToken(mode));
  await clearSession(mode);
  redirect(signInPath(mode));
}

export async function openDemo(pick: string) {
  if (!demoEnabled()) redirect("/signin");
  const result = await auth.demoSignIn(String(pick), await readToken("demo"));
  if (!result) redirect("/demo");
  await setSession("demo", result.token);
  redirect(path("demo", await home("demo", result.token)));
}

export async function resetDemo() {
  const viewer = await requireViewer("demo");
  const result = await auth.resetDemo(viewer);
  await setSession("demo", result.token);
  redirect(path("demo", await home("demo", result.token)));
}

export async function acceptInvite(mode: Mode, token: string, form: FormData): Promise<FormState> {
  checkMode(mode);
  const password = mode === "real" ? text(form, "password") : null;
  if (mode === "real" && password !== text(form, "again")) return { error: "The two passwords don't match." };
  const result = await auth.acceptInvite(mode, String(token), password);
  if (!result.ok) return { error: result.error };
  await setSession(mode, result.token);
  redirect(path(mode, await home(mode, result.token)));
}

export async function createLink(mode: Mode, accountId: string): Promise<FormState> {
  const viewer = await requireViewer(mode, CLINICAL);
  const result = await auth.createInvite(viewer, String(accountId));
  if (!result.ok) return { error: result.error };
  const link = `${await origin()}${path(mode, `/invite/${result.token}`)}`;
  return { ok: true, link, qr: await QRCode.toDataURL(link, { margin: 1, width: 240 }) };
}

export async function addPatient(mode: Mode, form: FormData): Promise<FormState> {
  const viewer = await requireViewer(mode, CLINICAL);
  const result = await people.addPatient(viewer, {
    name: text(form, "name"),
    email: text(form, "email"),
    birthDate: text(form, "birthDate"),
    foodAllergies: text(form, "foodAllergies").split(","),
    medicineAllergies: text(form, "medicineAllergies"),
  });
  return result.ok ? done(`${text(form, "name").trim()} added`) : { error: result.error };
}

export async function addCaregiver(mode: Mode, patientId: string, form: FormData): Promise<FormState> {
  const viewer = await requireViewer(mode, CLINICAL);
  const result = await people.addCaregiver(viewer, String(patientId), {
    name: text(form, "name"), email: text(form, "email"), relation: text(form, "relation"),
  });
  return result.ok ? done(`${text(form, "name").trim()} added as caregiver`) : { error: result.error };
}

export async function addToCareTeam(mode: Mode, patientId: string, form: FormData): Promise<FormState> {
  const viewer = await requireViewer(mode, CLINICAL);
  const result = await people.addToCareTeam(viewer, String(patientId), text(form, "staffId"));
  return result.ok ? done("Care team updated") : { error: result.error };
}

export async function addStaff(mode: Mode, form: FormData): Promise<FormState> {
  const viewer = await requireViewer(mode, ["doctor"]);
  const role = people.STAFF_ROLES.find((r) => r === text(form, "role")) ?? "nurse";
  const result = await people.addStaff(viewer, { name: text(form, "name"), email: text(form, "email"), role });
  return result.ok ? done(`${text(form, "name").trim()} added`) : { error: result.error };
}

export async function saveRoutine(mode: Mode, patientId: string, revision: number, routine: unknown, publish: boolean) {
  const viewer = await requireViewer(mode, CLINICAL);
  const result = await routines.saveRoutine(viewer, String(patientId), revision, routine, publish === true);
  if (result.ok) revalidatePath("/", "layout");
  return result;
}

export async function markDone(mode: Mode, patientId: string, itemId: string, time: string, date?: string): Promise<FormState> {
  const viewer = await requireViewer(mode);
  const result = await routines.mark(viewer, String(patientId), String(itemId), String(time), typeof date === "string" ? date : undefined);
  revalidatePath("/", "layout");
  return result.ok ? { ok: true } : { error: result.error };
}

export async function unmarkDone(mode: Mode, patientId: string, itemId: string, time: string): Promise<FormState> {
  const viewer = await requireViewer(mode);
  const result = await routines.unmark(viewer, String(patientId), String(itemId), String(time));
  revalidatePath("/", "layout");
  return result.ok ? { ok: true } : { error: result.error };
}

export async function reportUnavailable(mode: Mode, patientId: string, itemId: string, time: string, foodId: string, choice: string | null): Promise<FormState> {
  const viewer = await requireViewer(mode);
  const result = await routines.report(viewer, String(patientId), String(itemId), String(time), String(foodId), choice === null ? null : String(choice));
  revalidatePath("/", "layout");
  return result.ok ? { ok: true } : { error: result.error };
}

export async function takeBackReport(mode: Mode, patientId: string, itemId: string, time: string, foodId: string): Promise<FormState> {
  const viewer = await requireViewer(mode);
  const result = await routines.unreport(viewer, String(patientId), String(itemId), String(time), String(foodId));
  revalidatePath("/", "layout");
  return result.ok ? { ok: true } : { error: result.error };
}

export async function markReportSeen(mode: Mode, reportId: number): Promise<FormState> {
  const viewer = await requireViewer(mode, CLINICAL);
  const result = await alerts.markSeen(viewer, Number(reportId));
  revalidatePath("/", "layout");
  return result.ok ? { ok: true } : { error: result.error };
}

export async function sendMessage(mode: Mode, thread: string, body: string): Promise<FormState> {
  const viewer = await requireViewer(mode);
  const result = await chat.sendMessage(viewer, String(thread), String(body));
  if (result.ok) revalidatePath("/", "layout");
  return result.ok ? { ok: true } : { error: result.error };
}

export async function openedThread(mode: Mode, thread: string) {
  const viewer = await requireViewer(mode);
  await chat.markRead(viewer, String(thread));
}

const answer = (result: { ok: true } | { ok: false; error: string }, message?: string): FormState => {
  revalidatePath("/", "layout");
  return result.ok ? { ok: true, message } : { error: result.error };
};

export async function createReferral(mode: Mode, patientId: string, form: FormData): Promise<FormState> {
  const viewer = await requireViewer(mode, ["doctor"]);
  return answer(await referrals.createReferral(viewer, String(patientId), text(form, "to"), text(form, "reason")), "Referral sent");
}

export async function offerTimes(mode: Mode, id: string, form: FormData): Promise<FormState> {
  const viewer = await requireViewer(mode, ["doctor"]);
  // The fields are clock times in the Philippines.
  const times = form.getAll("time").map(String).filter(Boolean).map((t) => `${t}:00+08:00`);
  return answer(await referrals.offerTimes(viewer, String(id), times), "Times sent to the family");
}

export async function pickTime(mode: Mode, id: string, time: string, version: number): Promise<FormState> {
  const viewer = await requireViewer(mode, ["patient", "caregiver"]);
  return answer(await referrals.pickTime(viewer, String(id), String(time), Number(version)));
}

export async function markReferralSeen(mode: Mode, id: string): Promise<FormState> {
  return answer(await referrals.markReferralSeen(await requireViewer(mode, ["doctor"]), String(id)));
}

export async function sendReferralNote(mode: Mode, id: string, form: FormData): Promise<FormState> {
  const viewer = await requireViewer(mode, ["doctor"]);
  return answer(await referrals.sendNote(viewer, String(id), text(form, "note")), "Note sent");
}

export async function cancelReferral(mode: Mode, id: string): Promise<FormState> {
  return answer(await referrals.cancelReferral(await requireViewer(mode, ["doctor"]), String(id)));
}

export async function markNoteSeen(mode: Mode, id: string): Promise<FormState> {
  return answer(await referrals.markNoteSeen(await requireViewer(mode, ["doctor"]), String(id)));
}

export async function addWard(mode: Mode, form: FormData): Promise<FormState> {
  const viewer = await requireViewer(mode, ["doctor"]);
  return answer(await admissions.addWard(viewer, text(form, "name")), "Ward added");
}

export async function setNurseWard(mode: Mode, nurseId: string, form: FormData): Promise<FormState> {
  const viewer = await requireViewer(mode, ["doctor"]);
  return answer(await admissions.setNurseWard(viewer, String(nurseId), text(form, "ward") || null), "Station saved");
}

export async function admitPatient(mode: Mode, patientId: string, form: FormData): Promise<FormState> {
  const viewer = await requireViewer(mode, CLINICAL);
  return answer(await admissions.admit(viewer, String(patientId), text(form, "ward"), text(form, "room")), "Admitted. The ward can confirm arrival.");
}

export async function transferPatient(mode: Mode, patientId: string, form: FormData): Promise<FormState> {
  const viewer = await requireViewer(mode, CLINICAL);
  return answer(await admissions.transfer(viewer, String(patientId), text(form, "ward"), text(form, "room")), "Saved");
}

export async function cancelTransfer(mode: Mode, patientId: string): Promise<FormState> {
  return answer(await admissions.cancelTransfer(await requireViewer(mode, CLINICAL), String(patientId)));
}

export async function dischargePatient(mode: Mode, patientId: string): Promise<FormState> {
  return answer(await admissions.discharge(await requireViewer(mode, CLINICAL), String(patientId)));
}

export async function confirmArrival(mode: Mode, admissionId: string): Promise<FormState> {
  return answer(await admissions.confirmArrival(await requireViewer(mode, ["nurse"]), String(admissionId)));
}

export async function saveAllergies(mode: Mode, patientId: string, form: FormData): Promise<FormState> {
  const viewer = await requireViewer(mode, CLINICAL);
  return answer(await people.updateAllergies(viewer, String(patientId), text(form, "food").split(","), text(form, "medicine")), "Allergies saved");
}

/** One meal on the station or kitchen screen. The reference carries what the person was looking at. */
export async function mealStep(mode: Mode, step: "ready" | "checked" | "eaten", ref: meals.MealRef): Promise<FormState> {
  const viewer = await requireViewer(mode);
  const run = step === "ready" ? meals.markReady : step === "checked" ? meals.markChecked : meals.markEaten;
  return answer(await run(viewer, ref));
}

export async function mealNotEaten(mode: Mode, ref: meals.MealRef, reason: string): Promise<FormState> {
  return answer(await meals.markNotEaten(await requireViewer(mode), ref, String(reason)));
}

export async function mealProblem(mode: Mode, ref: meals.MealRef, kind: string, detail: string): Promise<FormState> {
  return answer(await meals.holdMeal(await requireViewer(mode), ref, String(kind), String(detail)));
}

export async function holdReply(mode: Mode, holdId: string, body: string): Promise<FormState> {
  return answer(await meals.replyToHold(await requireViewer(mode), String(holdId), String(body)));
}

export async function holdRelease(mode: Mode, holdId: string): Promise<FormState> {
  return answer(await meals.releaseHold(await requireViewer(mode, CLINICAL), String(holdId)));
}

export async function trayCleared(mode: Mode, id: number): Promise<FormState> {
  return answer(await meals.clearCancelled(await requireViewer(mode, ["kitchen"]), Number(id)));
}

export async function orderFeed(mode: Mode, patientId: string, form: FormData): Promise<FormState> {
  const viewer = await requireViewer(mode, CLINICAL);
  return answer(await feeding.addFeedOrder(viewer, String(patientId), {
    route: text(form, "route"), product: text(form, "product"), amountMl: Number(text(form, "amount")), rate: text(form, "rate"),
    times: form.getAll("time").map(String), note: text(form, "note"),
  }), "Feed ordered");
}

export async function stopFeed(mode: Mode, orderId: string): Promise<FormState> {
  return answer(await feeding.stopFeedOrder(await requireViewer(mode, CLINICAL), String(orderId)));
}

export async function feedGiven(mode: Mode, orderId: string, date: string, time: string, form: FormData): Promise<FormState> {
  const viewer = await requireViewer(mode, CLINICAL);
  return answer(await feeding.giveFeed(viewer, String(orderId), String(date), String(time), Number(text(form, "amount"))), "Recorded");
}

export async function addFluid(mode: Mode, patientId: string, form: FormData): Promise<FormState> {
  const viewer = await requireViewer(mode, CLINICAL);
  const [direction, category] = text(form, "what").split(":");
  return answer(await feeding.recordFluid(viewer, String(patientId), { direction, category, amountMl: Number(text(form, "amount")) }), "Recorded");
}

export async function strikeEntry(mode: Mode, id: number, form: FormData): Promise<FormState> {
  return answer(await feeding.strikeFluid(await requireViewer(mode, CLINICAL), Number(id), text(form, "reason")), "Struck out");
}

export async function addOwnFood(mode: Mode, input: Record<string, unknown>): Promise<{ error?: string; food?: Food }> {
  const result = await ownFoods.addFood(await requireViewer(mode, CLINICAL), input);
  return result.ok ? { food: result.food } : { error: result.error };
}

export async function removeOwnFood(mode: Mode, id: string): Promise<FormState> {
  return answer(await ownFoods.removeFood(await requireViewer(mode, CLINICAL), String(id)));
}

export async function addLab(mode: Mode, patientId: string, form: FormData): Promise<FormState> {
  const viewer = await requireViewer(mode, CLINICAL);
  const input = Object.fromEntries(["test", "result", "unit", "takenOn", "note"].map((k) => [k, text(form, k)]));
  return answer(await labs.recordLab(viewer, String(patientId), input), "Result saved");
}

export async function strikeLabResult(mode: Mode, id: number, form: FormData): Promise<FormState> {
  return answer(await labs.strikeLab(await requireViewer(mode, CLINICAL), Number(id), text(form, "reason")), "Struck out");
}

export async function addVitals(mode: Mode, patientId: string, form: FormData): Promise<FormState> {
  const viewer = await requireViewer(mode, CLINICAL);
  return answer(await vitals.recordVitals(viewer, String(patientId), Object.fromEntries(Object.keys(VITALS).map((k) => [k, text(form, k)]))), "Vitals recorded");
}

export async function saveVitalPlan(mode: Mode, patientId: string, form: FormData): Promise<FormState> {
  const viewer = await requireViewer(mode, CLINICAL);
  const limits = Object.fromEntries(Object.keys(VITALS).map((k) => [k, { min: text(form, `${k}-min`), max: text(form, `${k}-max`) }]));
  const every = text(form, "every");
  return answer(await vitals.setVitalPlan(viewer, String(patientId), limits, every ? Number(every) : null), "Limits saved");
}

export async function vitalSeen(mode: Mode, id: number): Promise<FormState> {
  return answer(await vitals.markVitalSeen(await requireViewer(mode, CLINICAL), Number(id)));
}

export async function askConsultation(mode: Mode, patientId: string, form: FormData): Promise<FormState> {
  const viewer = await requireViewer(mode, ["patient", "caregiver"]);
  return answer(await consults.requestConsultation(viewer, String(patientId), text(form, "topic"), text(form, "question")), "Sent to the dietitians");
}

export async function answerConsultation(mode: Mode, id: string, form: FormData): Promise<FormState> {
  return answer(await consults.replyConsultation(await requireViewer(mode, ["dietitian"]), String(id), text(form, "reply")), "Reply sent");
}

export async function offerConsultation(mode: Mode, id: string, form: FormData): Promise<FormState> {
  const viewer = await requireViewer(mode, ["dietitian"]);
  const times = form.getAll("time").map(String).filter(Boolean).map((t) => `${t}:00+08:00`);
  return answer(await consults.offerConsultTimes(viewer, String(id), times, text(form, "url")), "Times sent");
}

export async function chooseConsultation(mode: Mode, id: string, form: FormData): Promise<FormState> {
  const viewer = await requireViewer(mode, ["patient", "caregiver"]);
  return answer(await consults.pickConsultTime(viewer, String(id), text(form, "time")), "Booked");
}

export async function closeConsultation(mode: Mode, id: string): Promise<FormState> {
  return answer(await consults.closeConsultation(await requireViewer(mode, ["dietitian"]), String(id)));
}

export async function passQuestion(mode: Mode, messageId: number, toId: string): Promise<FormState> {
  return answer(await escalations.passOn(await requireViewer(mode, CLINICAL), Number(messageId), String(toId)));
}

export async function questionAnswered(mode: Mode, id: number): Promise<FormState> {
  return answer(await escalations.markAnswered(await requireViewer(mode, CLINICAL), Number(id)));
}
