import type { Metadata } from "next";
import Link from "next/link";
import { signOut } from "@/app/actions";
import { Avatar, PageHead } from "@/components/ui";
import { demoEnabled } from "@/lib/mode";
import { ROLE_LABEL, isStaff } from "@/lib/rules";
import { pageMode, requireViewer } from "@/lib/session";

export const metadata: Metadata = { title: "Account" };

export default async function AccountPage({ params }: PageProps<"/[mode]/account">) {
  const mode = await pageMode(params);
  const viewer = await requireViewer(mode);

  return (
    <>
      <PageHead title="Account" />
      <div className="grid max-w-xl gap-5">
        <section className="card flex items-center gap-4">
          <Avatar look={viewer.child ? "child" : viewer.role} name={viewer.name} size={72} />
          <p className="min-w-0 leading-tight">
            <span className="block font-extrabold">{viewer.name}</span>
            <span className="block text-small text-muted">{ROLE_LABEL[viewer.role]}{viewer.email && ` · ${viewer.email}`}</span>
          </p>
        </section>

        {mode === "real" ? (
          <>
            {/* Only staff: a patient who wandered into the demo could follow someone else's medicines. */}
            {isStaff(viewer.role) && demoEnabled() && (
              <section className="card">
                <h2 className="mb-1">Demo mode</h2>
                <p className="mb-4 text-muted">Practise with made-up patients. You stay signed in here.</p>
                <Link href="/demo" className="btn">Switch to demo mode</Link>
              </section>
            )}
            <form action={signOut.bind(null, mode)}><button className="btn w-full">Sign out</button></form>
          </>
        ) : (
          <Link href="/demo" className="btn">Switch account</Link>
        )}
      </div>
    </>
  );
}
