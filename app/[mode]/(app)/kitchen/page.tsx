import type { Metadata } from "next";
import Link from "next/link";
import { trayCleared } from "@/app/actions";
import { ActionButton } from "@/components/action-button";
import { Plate } from "@/components/art";
import { AutoRefresh } from "@/components/auto-refresh";
import { TicketCard } from "@/components/ticket";
import { PageHead } from "@/components/ui";
import { listWards } from "@/lib/admissions";
import { clock, shortDay } from "@/lib/format";
import { kitchenBoard } from "@/lib/meals";
import { path } from "@/lib/mode";
import { prepGroups } from "@/lib/prep";
import { FEEDING_LABEL } from "@/lib/routine";
import { pageMode, requireViewer } from "@/lib/session";

export const metadata: Metadata = { title: "Kitchen" };

export default async function KitchenPage({ params, searchParams }: PageProps<"/[mode]/kitchen">) {
  const mode = await pageMode(params);
  const viewer = await requireViewer(mode, ["kitchen"]);
  const [board, wards, query] = await Promise.all([kitchenBoard(viewer), listWards(viewer), searchParams]);
  const ward = wards.find((w) => w.name === query.ward)?.name ?? "";
  const todo = query.show === "todo";
  const shown = board!.tickets.filter((t) => (!ward || t.ward === ward) && (!todo || !t.ready));
  const link = (w: string, onlyTodo: boolean) => {
    const q = new URLSearchParams({ ...(w ? { ward: w } : {}), ...(onlyTodo ? { show: "todo" } : {}) }).toString();
    return path(mode, `/kitchen${q ? `?${q}` : ""}`);
  };
  const chip = (label: string, href: string, on: boolean) => (
    <Link key={label} href={href} aria-current={on ? "true" : undefined} className={`btn btn-small ${on ? "btn-primary" : ""}`}>{label}</Link>
  );

  return (
    <>
      <AutoRefresh />
      <PageHead title="Kitchen" sub="Trays for the next 12 hours, by mealtime. Updates by itself." />
      <nav aria-label="Filter trays" className="mb-5 flex flex-wrap gap-2">
        {chip("All wards", link("", todo), !ward)}
        {wards.map((w) => chip(w.name, link(w.name, todo), ward === w.name))}
        {chip("Not ready only", link(ward, !todo), todo)}
      </nav>

      {!!board!.cancelled.length && (
        <section className="mb-6" aria-labelledby="cancel-title">
          <h2 id="cancel-title" className="mb-3">Don&apos;t serve</h2>
          <ul className="grid gap-3">
            {board!.cancelled.map((c) => (
              <li key={c.id} className="notice notice-error flex flex-wrap items-center justify-between gap-2">
                <span>⚠ {c.label} for {c.name}, {shortDay(c.date)}: cancelled after the tray was made.</span>
                <ActionButton action={trayCleared.bind(null, mode, c.id)} label="Tray removed" className="btn btn-small" />
              </li>
            ))}
          </ul>
        </section>
      )}

      {!!(board!.noPlan.length || board!.noTray.length) && (
        <ul className="mb-6 grid gap-2">
          {board!.noPlan.map((p) => <li key={p.patientId} className="notice notice-error">⚠ {p.name}, {p.ward} room {p.room}: admitted with no meal plan yet.</li>)}
          {board!.noTray.map((p) => <li key={p.patientId} className="notice notice-error">No tray for {p.name}, {p.ward} room {p.room}. Fed {p.feeding.map((f) => FEEDING_LABEL[f]).join(" + ")}.</li>)}
        </ul>
      )}

      {!shown.length ? (
        <div className="card py-8 text-center">
          <Plate className="mx-auto w-full max-w-xs" />
          <p className="mt-4 text-muted">No trays to make here right now.</p>
        </div>
      ) : (
        prepGroups(shown).map((group) => (
          <section key={group.key} className="mb-8">
            <h2>{group.meal}, {clock(group.time)} <span className="text-small font-bold text-muted">{shortDay(group.date)}</span></h2>
            <p className="mb-3 text-muted">{group.summary}</p>
            <ul className="grid items-start gap-4 lg:grid-cols-2">
              {group.tickets.map((t) => <li key={`${t.patientId}-${t.itemId}-${t.date}`}><TicketCard mode={mode} ticket={t} who="kitchen" /></li>)}
            </ul>
          </section>
        ))
      )}
    </>
  );
}
