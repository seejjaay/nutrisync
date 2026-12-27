import { NextResponse, type NextRequest } from "next/server";
import { demoEnabled, route } from "@/lib/mode";

// One set of pages serves both modes: /... is real, /demo/... is demo.
// This only picks the page. Every page and action still checks the session itself.
export function proxy(request: NextRequest) {
  const target = route(request.nextUrl.pathname, demoEnabled());
  if (!target) return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = target;
  return NextResponse.rewrite(url);
}

export const config = { matcher: ["/((?!_next/|icon.svg|favicon.ico).*)"] };
