import { NextResponse, type NextRequest } from "next/server";
import { demoEnabled, route } from "@/lib/mode";

// One set of pages serves both modes: /... is real, /demo/... is demo.
// This only picks the page. Every page and action still checks the session itself.
export function proxy(request: NextRequest) {
  const target = route(request.nextUrl.pathname, demoEnabled());
  if (!target) return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = target;
  // Vercel would otherwise send the "not found" page with a success code.
  return NextResponse.rewrite(url, target === "/404" ? { status: 404 } : undefined);
}

export const config = { matcher: ["/((?!_next/|icon.svg|favicon.ico).*)"] };
