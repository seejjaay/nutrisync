"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import type { FormState } from "@/app/actions";

const nothing = () => () => {};
/** False until the page can respond to taps, so nothing is submitted half-loaded. */
const useReady = () => useSyncExternalStore(nothing, () => true, () => false);

export function ActionForm({ action, submit, busy = "Saving", children }: {
  action: (form: FormData) => Promise<FormState>;
  submit: string;
  busy?: string;
  children: React.ReactNode;
}) {
  const [state, setState] = useState<FormState>({});
  const [pending, start] = useTransition();
  const ready = useReady();
  return (
    // method="post" keeps what was typed out of the address bar, whatever happens.
    <form
      method="post"
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        setState({});
        start(async () => {
          const result = await action(data);
          if (!result) return;
          setState(result);
          if (result.ok) form.reset();
        });
      }}
    >
      {children}
      {state.error && <p role="alert" className="notice notice-error">{state.error}</p>}
      {state.message && <p role="status" className="notice notice-ok">✓ {state.message}</p>}
      <button className="btn btn-primary w-full" disabled={!ready || pending}>{pending ? busy : submit}</button>
    </form>
  );
}

/** Makes a one-time sign-in link and shows it to copy or scan. */
export function LinkButton({ action, label, name }: { action: () => Promise<FormState>; label: string; name: string }) {
  const [state, setState] = useState<FormState>({});
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();
  const ready = useReady();
  return (
    <div className={state.link || state.error ? "grid w-full gap-3" : "grid gap-3"}>
      <button
        type="button"
        className="btn btn-small justify-self-start"
        disabled={!ready || pending}
        aria-label={`${label} for ${name}`}
        onClick={() => start(async () => { setCopied(false); setState((await action()) ?? {}); })}
      >
        {pending ? "Making link" : label}
      </button>
      {state.error && <p role="alert" className="notice notice-error">{state.error}</p>}
      {state.link && (
        <div className="grid gap-3 rounded-2xl bg-tint p-4">
          <p className="text-small font-bold">Send this to {name} only. It works once and expires in 7 days.</p>
          <input className="field text-small" readOnly value={state.link} aria-label={`Sign-in link for ${name}`} onFocus={(e) => e.target.select()} />
          <button type="button" className="btn btn-small" onClick={() => navigator.clipboard.writeText(state.link!).then(() => setCopied(true))}>
            {copied ? "✓ Copied" : "Copy link"}
          </button>
          {/* A data URL made on the server, so there is nothing for next/image to optimise. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {state.qr && <img src={state.qr} alt={`QR code of the sign-in link for ${name}`} width={180} height={180} className="justify-self-center rounded-xl" />}
        </div>
      )}
    </div>
  );
}
