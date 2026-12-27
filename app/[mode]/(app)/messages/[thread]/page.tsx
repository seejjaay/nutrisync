import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Composer, LiveThread } from "@/components/chat";
import { PassOn } from "@/components/pass-on";
import { ThreadList } from "@/components/thread-list";
import { getThread, listThreads } from "@/lib/chat";
import { escalationTargets } from "@/lib/escalations";
import { dateTime } from "@/lib/format";
import { path } from "@/lib/mode";
import { HOME, ROLE_LABEL } from "@/lib/rules";
import { pageMode, requireViewer } from "@/lib/session";

export const metadata: Metadata = { title: "Conversation" };

export default async function ThreadPage({ params }: PageProps<"/[mode]/messages/[thread]">) {
  const mode = await pageMode(params);
  const viewer = await requireViewer(mode);
  if (viewer.child) redirect(path(mode, HOME[viewer.role]));
  const { thread: key } = await params;
  const [found, threads] = await Promise.all([getThread(viewer, key), listThreads(viewer)]);
  if (!found) notFound();
  const { thread, messages } = found;
  // Staff can send a question from the care group on to whoever should answer it.
  const targets = thread.kind === "group" ? await escalationTargets(viewer, thread.patientId) : [];

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[22rem_minmax(0,1fr)]">
      <div className="hidden min-w-0 lg:block">
        <h2 className="mb-3">Messages</h2>
        <ThreadList mode={mode} threads={threads} open={key} />
      </div>
      <section className="grid gap-4" aria-labelledby="thread-title">
        <header>
          <Link href={path(mode, "/messages")} className="text-small font-bold lg:hidden">‹ All messages</Link>
          <h1 id="thread-title" className="!text-card">{thread.title}</h1>
          <p className="text-small text-muted">
            {thread.kind === "group" ? "Everyone in this care group can read what is written here." : "Only the two of you can read this."}
          </p>
        </header>
        <div className="card !p-3 sm:!p-4">
          <ul className="grid max-h-[34dvh] lg:max-h-[55dvh] gap-3 overflow-y-auto" aria-label="Messages in this conversation" tabIndex={0}>
            {!messages.length && <li className="py-6 text-center text-muted">No messages yet. Say hello.</li>}
            {messages.map((m) => (
              <li key={m.id} className={`max-w-[85%] rounded-2xl px-4 py-2 ${m.mine ? "justify-self-end bg-berry text-white" : "justify-self-start bg-tint"}`}>
                <p className="text-small font-extrabold">{m.mine ? "You" : m.sender}{!m.mine && `, ${ROLE_LABEL[m.role].toLowerCase()}`}</p>
                <p className="whitespace-pre-wrap break-words">{m.body}</p>
                <p className={`text-small ${m.mine ? "text-white/85" : "text-muted"}`}>{dateTime(m.at)}</p>
                {!m.mine && !!targets.length && (m.role === "patient" || m.role === "caregiver") && <PassOn mode={mode} messageId={m.id} targets={targets} />}
              </li>
            ))}
            <li aria-hidden="true"><LiveThread mode={mode} thread={key} latest={messages.at(-1)?.id ?? 0} /></li>
          </ul>
        </div>
        <Composer mode={mode} thread={key} />
        <p className="text-small text-muted">Not for emergencies. If it can’t wait, call your local emergency number.</p>
      </section>
    </div>
  );
}
