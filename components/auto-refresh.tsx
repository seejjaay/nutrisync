"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";

/** Keeps a ward or kitchen screen up to date while it is open. */
export function AutoRefresh({ seconds = 15 }: { seconds?: number }) {
  const router = useRouter();
  const [refreshing, start] = useTransition();
  const busy = useRef(false);
  useEffect(() => { busy.current = refreshing; }, [refreshing]);
  useEffect(() => {
    const timer = setInterval(() => {
      if (!busy.current && document.visibilityState === "visible") start(() => router.refresh());
    }, seconds * 1000);
    return () => clearInterval(timer);
  }, [router, seconds]);
  return null;
}
