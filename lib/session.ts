import "server-only";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { SESSION_DAYS, viewerFromToken } from "./auth";
import { isMode, path, type Mode } from "./mode";
import { homeFor } from "./rules";
import type { Role, Viewer } from "./types";

// Two separate cookies, so signing in to the demo never touches the real sign-in.
const COOKIE: Record<Mode, string> = { real: "ns_session", demo: "ns_demo_session" };

export const readToken = async (mode: Mode) => (await cookies()).get(COOKIE[mode])?.value;

export async function setSession(mode: Mode, token: string) {
  (await cookies()).set(COOKIE[mode], token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  });
}

export async function clearSession(mode: Mode) {
  (await cookies()).delete(COOKIE[mode]);
}

export const getViewer = cache(async (mode: Mode): Promise<Viewer | null> => viewerFromToken(mode, await readToken(mode)));

export const signInPath = (mode: Mode) => path(mode, mode === "demo" ? "/" : "/signin");

/** For pages and actions: sends the signed-out to sign in, and the wrong role home. */
export async function requireViewer(mode: Mode, roles?: Role[]): Promise<Viewer> {
  if (!isMode(mode)) notFound();
  const viewer = await getViewer(mode);
  if (!viewer) redirect(signInPath(mode));
  if (roles && !roles.includes(viewer.role)) redirect(path(mode, homeFor(viewer)));
  return viewer;
}

/** The mode named by a page's address. */
export async function pageMode(params: Promise<{ mode: string }>): Promise<Mode> {
  const { mode } = await params;
  if (!isMode(mode)) notFound();
  return mode;
}

/** This site's own address, for links people copy or scan. */
export async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}
