import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { signIn } from "@/app/actions";
import { ActionForm } from "@/components/forms";
import { NurseScene } from "@/components/nurse-scene";
import { Logo } from "@/components/ui";
import { demoEnabled } from "@/lib/mode";
import { homeFor } from "@/lib/rules";
import { getViewer, pageMode } from "@/lib/session";

export const metadata: Metadata = { title: "Sign in" };

const STEPS = [
  ["1", "Your care team sets the routine", "Meals and medicines, based on your prescription."],
  ["2", "You follow it through the day", "See what to take now and what comes next."],
  ["3", "Something not available?", "Get an alternative that fits, or tell your care team."],
];

const STEP_COLORS = ["bg-lilac-tint text-lilac", "bg-mint-tint text-leaf", "bg-butter-tint text-amber"];

export default async function SignInPage({ params }: PageProps<"/[mode]/signin">) {
  if ((await pageMode(params)) === "demo") redirect("/demo");
  const viewer = await getViewer("real");
  if (viewer) redirect(homeFor(viewer));

  return (
    <main id="main" className="mx-auto grid min-h-dvh max-w-6xl content-center gap-10 px-5 py-10 lg:grid-cols-[1fr_26rem] lg:gap-16 lg:px-10 lg:py-6">
      <section className="self-center text-center">
        <p className="mb-4 flex items-center justify-center gap-3 text-lead font-extrabold"><Logo size={40} />NutriSync</p>
        <h1>Know what to eat, and when to take it.</h1>
        <p className="mt-3 text-lead text-muted">Connecting Patient Care Through Nutrition and Technology.</p>
        <NurseScene className="mx-auto w-full max-w-xs lg:max-w-[29rem]" />
      </section>

      <div className="grid gap-6 self-center">
      <section className="card" aria-labelledby="signin-title">
        <h2 id="signin-title" className="mb-4">Sign in</h2>
        <ActionForm action={signIn.bind(null, "real")} submit="Sign in" busy="Signing in">
          <label><span className="label">Email</span><input className="field" type="email" name="email" autoComplete="email" required /></label>
          <label><span className="label">Password</span><input className="field" type="password" name="password" autoComplete="current-password" required /></label>
        </ActionForm>
        <p className="mt-4 text-small text-muted">New here or forgot your password? Ask your doctor or nurse for a sign-in link.</p>
        {demoEnabled() && (
          <p className="mt-5 border-t border-line pt-5"><Link href="/demo" className="btn w-full">Try demo mode</Link></p>
        )}
      </section>
        <ol className="hidden gap-4 lg:grid">
          {STEPS.map(([n, title, detail]) => (
            <li key={n} className="flex items-start gap-4">
              <span aria-hidden="true" className={`grid h-11 w-11 shrink-0 place-items-center rounded-full font-extrabold ${STEP_COLORS[Number(n) - 1]}`}>{n}</span>
              <span><span className="block font-extrabold">{title}</span><span className="text-muted">{detail}</span></span>
            </li>
          ))}
        </ol>
      </div>
    </main>
  );
}
