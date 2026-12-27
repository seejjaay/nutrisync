/** Real mode lives at /..., demo mode at /demo/.... The address decides, never a cookie. */
export type Mode = "real" | "demo";

export const isMode = (value: unknown): value is Mode => value === "real" || value === "demo";

export function path(mode: Mode, to: string): string {
  if (mode === "real") return to;
  return to === "/" ? "/demo" : `/demo${to}`;
}

export const withoutMode = (pathname: string) => pathname.replace(/^\/(demo|real)(?=\/|$)/, "") || "/";

/** Which internal page serves an address. Null means the address is used as it is. */
export function route(pathname: string, demoEnabled: boolean): string | null {
  if (/^\/real(\/|$)/.test(pathname)) return "/404";
  if (/^\/demo(\/|$)/.test(pathname)) return demoEnabled ? null : "/404";
  return pathname === "/" ? "/real" : `/real${pathname}`;
}

export const demoEnabled = () => process.env.DEMO_ENABLED !== "false";
