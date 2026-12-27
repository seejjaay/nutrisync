"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { openedThread, sendMessage } from "@/app/actions";
import type { Mode } from "@/lib/mode";
import { MAX_MESSAGE } from "@/lib/messaging";

/** Keeps an open chat up to date, and records that it has been read. */
export function LiveThread({ mode, thread, latest }: { mode: Mode; thread: string; latest: number }) {
  const router = useRouter();
  const [refreshing, start] = useTransition();
  const busy = useRef(false);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => { busy.current = refreshing; }, [refreshing]);
  useEffect(() => {
    // Skips a turn while the last one is still loading, so slow connections don't pile them up.
    const timer = setInterval(() => {
      if (!busy.current && document.visibilityState === "visible") start(() => router.refresh());
    }, 5000);
    return () => clearInterval(timer);
  }, [router]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
    openedThread(mode, thread);
  }, [mode, thread, latest]);

  return <div ref={end} />;
}

export function Composer({ mode, thread }: { mode: Mode; thread: string }) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const send = () => {
    if (!text.trim() || pending) return;
    start(async () => {
      const result = await sendMessage(mode, thread, text);
      setError(result?.error ?? "");
      // What was typed stays if it could not be sent.
      if (result?.ok) setText("");
    });
  };
  return (
    <form method="post" className="grid gap-2" onSubmit={(e) => { e.preventDefault(); send(); }}>
      {error && <p role="alert" className="notice notice-error text-small">{error}</p>}
      <div className="flex items-end gap-2">
        <textarea
          className="field min-w-0 flex-1 resize-none" rows={2} name="body" aria-label="Your message" placeholder="Write a message"
          maxLength={MAX_MESSAGE} value={text} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }}
        />
        <button className="btn btn-primary" disabled={pending || !text.trim()}>{pending ? "Sending" : "Send"}</button>
      </div>
    </form>
  );
}
