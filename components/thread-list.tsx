import Link from "next/link";
import type { ThreadRow } from "@/lib/chat";
import { dateTime, firstName } from "@/lib/format";
import { path, type Mode } from "@/lib/mode";
import { Avatar } from "./ui";

export function ThreadList({ mode, threads, open }: { mode: Mode; threads: ThreadRow[]; open?: string }) {
  return (
    <ul className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
      {threads.map((t) => (
        <li key={t.key}>
          <Link href={path(mode, `/messages/${t.key}`)} aria-current={open === t.key ? "page" : undefined}
            className={`card card-link flex items-center gap-3 !p-3 ${open === t.key ? "!border-berry" : ""}`}>
            <Avatar look={t.kind === "group" ? "caregiver" : t.about.startsWith("Private") ? "doctor" : t.about === "Patient" ? "patient" : "caregiver"} name={t.title} />
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block font-extrabold">{t.title}</span>
              <span className="block text-small text-muted">{t.about}</span>
              {t.last && (
                <span className="mt-1 block truncate text-small">{firstName(t.last.sender)}: {t.last.body}</span>
              )}
              {t.last && <span className="block text-small text-muted">{dateTime(t.last.at)}</span>}
            </span>
            {t.unread > 0 && <span className="chip chip-now">{t.unread}<span className="sr-only"> unread</span></span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}
