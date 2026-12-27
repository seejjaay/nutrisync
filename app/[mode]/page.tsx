import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { openDemo } from "@/app/actions";
import { Plate } from "@/components/art";
import { Avatar, Logo } from "@/components/ui";
import { demoAccounts } from "@/lib/auth";
import { homeFor, ROLE_LABEL } from "@/lib/rules";
import { getViewer, pageMode, readToken } from "@/lib/session";

export const metadata: Metadata = { title: "Try NutriSync" };

export default async function Start({ params }: PageProps<"/[mode]">) {
  const mode = await pageMode(params);
  if (mode === "real") {
    const viewer = await getViewer("real");
    redirect(viewer ? homeFor(viewer) : "/signin");
  }

  const accounts = await demoAccounts(await readToken("demo"));
  const groups = [
    { title: "Care team and kitchen", people: accounts.filter((a) => !["patient", "caregiver"].includes(a.role)) },
    { title: "Patients and family", people: accounts.filter((a) => ["patient", "caregiver"].includes(a.role)) },
  ];
  return (
    <main id="main" className="mx-auto max-w-4xl px-5 py-10 lg:py-16">
      <div className="flex items-center justify-between gap-6">
        <div>
          <p className="mb-6 flex items-center gap-3 text-lead font-extrabold"><Logo size={38} />NutriSync</p>
          <h1>Who do you want to be?</h1>
          <p className="mt-2 text-muted">Everyone here is made up. You can switch at any time.</p>
        </div>
        <Plate className="hidden w-44 shrink-0 sm:block" />
      </div>
      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        {groups.map((group) => (
          <section key={group.title} aria-label={group.title}>
            <h2 className="mb-3">{group.title}</h2>
            <ul className="grid gap-3">
              {group.people.map((a) => (
                <li key={a.pick}>
                  <form action={openDemo.bind(null, a.pick)}>
                    <button className="card card-link flex w-full cursor-pointer items-center gap-4 !p-4 text-left">
                      <Avatar look={a.child ? "child" : a.role} name={a.name} size={56} />
                      <span className="flex-1 leading-tight">
                        <span className="block font-extrabold">{a.name}</span>
                        <span className="text-small text-muted">{ROLE_LABEL[a.role]}{a.ward && `, ${a.ward}`}</span>
                      </span>
                      {a.current && <span className="chip">✓ Signed in</span>}
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </main>
  );
}
