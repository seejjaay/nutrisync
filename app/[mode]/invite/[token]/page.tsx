import type { Metadata } from "next";
import { acceptInvite } from "@/app/actions";
import { ActionForm } from "@/components/forms";
import { Logo } from "@/components/ui";
import { MIN_PASSWORD, peekInvite } from "@/lib/auth";
import { firstName } from "@/lib/format";
import { pageMode } from "@/lib/session";

export const metadata: Metadata = { title: "Set up your sign-in" };

export default async function InvitePage({ params }: PageProps<"/[mode]/invite/[token]">) {
  const mode = await pageMode(params);
  const { token } = await params;
  const invite = await peekInvite(mode, token);

  return (
    <main id="main" className="mx-auto max-w-md px-5 py-12">
      <p className="mb-8 flex items-center gap-3 text-lead font-extrabold"><Logo size={40} />NutriSync</p>
      {!invite ? (
        <div className="card">
          <h2>This link no longer works</h2>
          <p className="mt-2 text-muted">It was already used or has expired. Ask your doctor or nurse for a new one.</p>
        </div>
      ) : (
        <div className="card">
          <h2 className="mb-1">Hi {firstName(invite.name)}</h2>
          {mode === "real" ? (
            <>
              <p className="mb-5 text-muted">You&apos;ll sign in with <strong className="text-ink">{invite.email}</strong>. Choose a password.</p>
              <ActionForm action={acceptInvite.bind(null, mode, token)} submit="Save password" busy="Saving">
                <label>
                  <span className="label">New password</span>
                  <input className="field" type="password" name="password" autoComplete="new-password" minLength={MIN_PASSWORD} required />
                  <span className="hint">At least {MIN_PASSWORD} characters.</span>
                </label>
                <label><span className="label">Type it again</span><input className="field" type="password" name="again" autoComplete="new-password" required /></label>
              </ActionForm>
            </>
          ) : (
            <>
              <p className="mb-5 text-muted">This is demo mode, so no password is needed.</p>
              <ActionForm action={acceptInvite.bind(null, mode, token)} submit="Open this account" busy="Opening">{null}</ActionForm>
            </>
          )}
        </div>
      )}
    </main>
  );
}
