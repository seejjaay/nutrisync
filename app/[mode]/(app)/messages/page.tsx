import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Plate } from "@/components/art";
import { ThreadList } from "@/components/thread-list";
import { PageHead } from "@/components/ui";
import { listThreads } from "@/lib/chat";
import { path } from "@/lib/mode";
import { HOME, isStaff } from "@/lib/rules";
import { pageMode, requireViewer } from "@/lib/session";

export const metadata: Metadata = { title: "Messages" };

export default async function MessagesPage({ params }: PageProps<"/[mode]/messages">) {
  const mode = await pageMode(params);
  const viewer = await requireViewer(mode);
  // Patients under 18 have no messages; their caregiver handles it.
  if (viewer.child) redirect(path(mode, HOME[viewer.role]));
  const threads = await listThreads(viewer);

  return (
    <>
      <PageHead title="Messages" sub={isStaff(viewer.role) ? "Patients, families and care groups" : "Your care team and family"} />
      {(viewer.role === "patient" || viewer.role === "caregiver") && (
        <p className="mb-5"><Link href={path(mode, "/consultations")} className="btn btn-primary">Ask a dietitian</Link></p>
      )}
      {(viewer.role === "doctor" || viewer.role === "nurse") && (
        <p className="mb-5"><Link href={path(mode, "/consultations")} className="btn">Consultation requests</Link></p>
      )}
      {threads.length ? (
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[22rem_minmax(0,1fr)]">
          <ThreadList mode={mode} threads={threads} />
          <div className="card hidden py-10 text-center lg:block">
            <Plate className="mx-auto w-full max-w-xs" />
            <p className="mt-4 text-muted">Choose a conversation.</p>
          </div>
        </div>
      ) : (
        <p className="card card-tint">No conversations yet. They appear once you have patients in your care.</p>
      )}
    </>
  );
}
