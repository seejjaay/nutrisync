"use client";

import Link from "next/link";
import { useRef, useTransition } from "react";
import { resetDemo } from "@/app/actions";

const item = "inline-flex min-h-11 items-center rounded-full px-1.5 font-extrabold text-white underline sm:px-3";

/** Shorter words on a phone, so the bar stays one line. */
const Label = ({ short, long }: { short: string; long: string }) => (
  <>
    <span className="sm:hidden">{short}</span>
    <span className="hidden sm:inline">{long}</span>
  </>
);

export function DemoBar({ signedIn }: { signedIn: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, start] = useTransition();
  return (
    <aside aria-label="Demo mode" className="bg-ink text-small text-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-1 px-2 sm:gap-x-2 sm:px-3 lg:justify-end lg:px-10">
        <p className="mr-auto py-2 font-extrabold uppercase tracking-wide"><Label short="Demo" long="● Demo mode" /></p>
        {signedIn && <Link href="/demo" className={item} aria-label="Switch account"><Label short="Switch" long="Switch account" /></Link>}
        {signedIn && <button type="button" className={item} aria-label="Reset demo" onClick={() => dialog.current?.showModal()}><Label short="Reset" long="Reset demo" /></button>}
        <Link href="/" className={item} aria-label="Switch to real mode"><Label short="Real mode" long="Switch to real mode" /></Link>
      </div>
      <dialog ref={dialog} aria-label="Reset demo" className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-3xl p-6 text-body text-ink backdrop:bg-ink/50">
        <h2>Reset the demo?</h2>
        <p className="mt-2">Everything you changed in the demo goes back to how it started. Real records are not touched.</p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" className="btn" onClick={() => dialog.current?.close()}>Keep my changes</button>
          <button type="button" className="btn btn-primary" disabled={pending} onClick={() => start(async () => { await resetDemo(); dialog.current?.close(); })}>
            {pending ? "Resetting" : "Reset demo"}
          </button>
        </div>
      </dialog>
    </aside>
  );
}
