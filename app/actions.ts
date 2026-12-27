"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import QRCode from "qrcode";
import * as alerts from "@/lib/alerts";
import * as auth from "@/lib/auth";
import * as chat from "@/lib/chat";
import { demoEnabled, isMode, path, type Mode } from "@/lib/mode";
import * as people from "@/lib/people";
import * as routines from "@/lib/routines";
import { HOME } from "@/lib/rules";
import { clearSession, origin, readToken, requireViewer, setSession, signInPath } from "@/lib/session";

// Every export here can be called by anyone with any arguments, so each one checks the session itself.

export type FormState = { ok?: boolean; error?: string; message?: string; link?: string; qr?: string };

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
  redirect(HOME[result.role]);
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
  redirect(path("demo", HOME[result.role]));
}

export async function resetDemo() {
  const viewer = await requireViewer("demo");
  const result = await auth.resetDemo(viewer);
  await setSession("demo", result.token);
  redirect(path("demo", HOME[result.role]));
}

export async function acceptInvite(mode: Mode, token: string, form: FormData): Promise<FormState> {
  checkMode(mode);
  const password = mode === "real" ? text(form, "password") : null;
  if (mode === "real" && password !== text(form, "again")) return { error: "The two passwords don't match." };
  const result = await auth.acceptInvite(mode, String(token), password);
  if (!result.ok) return { error: result.error };
  await setSession(mode, result.token);
  redirect(path(mode, HOME[result.role]));
}

export async function createLink(mode: Mode, accountId: string): Promise<FormState> {
  const viewer = await requireViewer(mode, ["doctor", "nurse"]);
  const result = await auth.createInvite(viewer, String(accountId));
  if (!result.ok) return { error: result.error };
  const link = `${await origin()}${path(mode, `/invite/${result.token}`)}`;
  return { ok: true, link, qr: await QRCode.toDataURL(link, { margin: 1, width: 240 }) };
}

export async function addPatient(mode: Mode, form: FormData): Promise<FormState> {
  const viewer = await requireViewer(mode, ["doctor", "nurse"]);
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
  const viewer = await requireViewer(mode, ["doctor", "nurse"]);
  const result = await people.addCaregiver(viewer, String(patientId), {
    name: text(form, "name"), email: text(form, "email"), relation: text(form, "relation"),
  });
  return result.ok ? done(`${text(form, "name").trim()} added as caregiver`) : { error: result.error };
}

export async function addToCareTeam(mode: Mode, patientId: string, form: FormData): Promise<FormState> {
  const viewer = await requireViewer(mode, ["doctor", "nurse"]);
  const result = await people.addToCareTeam(viewer, String(patientId), text(form, "staffId"));
  return result.ok ? done("Care team updated") : { error: result.error };
}

export async function addStaff(mode: Mode, form: FormData): Promise<FormState> {
  const viewer = await requireViewer(mode, ["doctor"]);
  const role = text(form, "role") === "doctor" ? "doctor" : "nurse";
  const result = await people.addStaff(viewer, { name: text(form, "name"), email: text(form, "email"), role });
  return result.ok ? done(`${text(form, "name").trim()} added`) : { error: result.error };
}

export async function saveRoutine(mode: Mode, patientId: string, revision: number, routine: unknown, publish: boolean) {
  const viewer = await requireViewer(mode, ["doctor", "nurse"]);
  const result = await routines.saveRoutine(viewer, String(patientId), revision, routine, publish === true);
  if (result.ok) revalidatePath("/", "layout");
  return result;
}

export async function markDone(mode: Mode, patientId: string, itemId: string, time: string): Promise<FormState> {
  const viewer = await requireViewer(mode);
  const result = await routines.mark(viewer, String(patientId), String(itemId), String(time));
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
  const viewer = await requireViewer(mode, ["doctor", "nurse"]);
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
