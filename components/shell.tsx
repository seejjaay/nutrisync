"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { path, withoutMode, type Mode } from "@/lib/mode";
import { ROLE_LABEL } from "@/lib/rules";
import type { Role } from "@/lib/types";
import type { Look } from "./characters";
import { Avatar, Logo } from "./ui";

const ICONS = {
  today: "M5 5h14v15H5zM5 10h14M9 3v4M15 3v4",
  routine: "M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01",
  people: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM3 20c0-3.5 2.7-6 6-6s6 2.5 6 6M16 11a3 3 0 1 0 0-6M17 14c2.4.5 4 2.6 4 6",
  progress: "M5 20v-8M12 20V5M19 20v-5M3 20h18",
  messages: "M4 5h16v11H9l-5 4ZM8 9h8M8 12h5",
  alerts: "M6 17v-6a6 6 0 1 1 12 0v6l2 2H4ZM10 21h4",
  consult: "M4 5h16v11H9l-5 4ZM12 8v5M9.500 10.500h5",
  station: "M3 21h18M5 21V7l7-4 7 4v14M12 9v6M9 12h6",
  tray: "M3 17h18M5 17a7 7 0 0 1 14 0M12 7v3",
  team: "M9 4H6v17h12V4h-3M9 3h6v3H9zM12 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM9 17c.6-2.4 5.4-2.4 6 0",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM5 21c0-4 3-6 7-6s7 2 7 6",
};

type Item = { to: string; label: string; icon: keyof typeof ICONS };

const HOME_ITEMS: Record<Role, Item[]> = {
  doctor: [{ to: "/patients", label: "Patients", icon: "people" }, { to: "/alerts", label: "Alerts", icon: "alerts" }, { to: "/messages", label: "Messages", icon: "messages" }, { to: "/team", label: "Team", icon: "team" }],
  nurse: [{ to: "/patients", label: "Patients", icon: "people" }, { to: "/alerts", label: "Alerts", icon: "alerts" }, { to: "/messages", label: "Messages", icon: "messages" }],
  dietitian: [{ to: "/patients", label: "Patients", icon: "people" }, { to: "/consultations", label: "Consults", icon: "consult" }, { to: "/alerts", label: "Alerts", icon: "alerts" }, { to: "/messages", label: "Messages", icon: "messages" }],
  kitchen: [{ to: "/kitchen", label: "Kitchen", icon: "tray" }],
  patient: [{ to: "/today", label: "Today", icon: "today" }, { to: "/routine", label: "My routine", icon: "routine" }, { to: "/progress", label: "Progress", icon: "progress" }, { to: "/messages", label: "Messages", icon: "messages" }],
  caregiver: [{ to: "/today", label: "Today", icon: "today" }, { to: "/routine", label: "Routine", icon: "routine" }, { to: "/progress", label: "Progress", icon: "progress" }, { to: "/messages", label: "Messages", icon: "messages" }],
};

const Icon = ({ name }: { name: keyof typeof ICONS }) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={ICONS[name]} />
  </svg>
);

export function Shell({ mode, name, role, look, badges, station, children }: {
  mode: Mode; name: string; role: Role; look: Look;
  /** A nurse assigned to a ward has a station of their own. */
  station: boolean;
  /** What is waiting, by menu address. */
  badges: Record<string, number>;
  children: React.ReactNode;
}) {
  const here = withoutMode(usePathname());
  // Patients under 18 have no messages. Account sits behind the picture on phones, so the bottom menu stays roomy.
  const home: Item[] = station ? [{ to: "/station", label: "Station", icon: "station" }, ...HOME_ITEMS[role].filter((i) => i.to !== "/team")] : HOME_ITEMS[role];
  const main = home.filter((i) => !(i.to === "/messages" && look === "child"));
  const items: Item[] = [...main, { to: "/account", label: "Account", icon: "user" }];
  const count = (to: string) => badges[to] ?? 0;

  const link = (item: Item, stacked: boolean) => {
    const active = here === item.to || here.startsWith(`${item.to}/`);
    return (
      <Link
        key={item.to}
        href={path(mode, item.to)}
        aria-current={active ? "page" : undefined}
        className={`relative flex items-center font-extrabold no-underline ${stacked ? "flex-1 flex-col gap-0.5 rounded-full py-2 text-small" : "gap-3 rounded-2xl px-4 py-3"} ${
          active ? "bg-tint text-berry" : "text-muted hover:bg-tint/60"
        }`}
      >
        <Icon name={item.icon} />
        {item.label}
        {count(item.to) > 0 && (
          <span className={`chip chip-now !px-2 ${stacked ? "absolute left-1/2 top-0 ml-1" : "ml-auto"}`}>
            {count(item.to)}
            <span className="sr-only"> new</span>
          </span>
        )}
      </Link>
    );
  };

  return (
    <div className="lg:flex">
      <header className="no-print flex items-center gap-3 px-5 pt-4 lg:hidden">
        <Logo />
        <p className="flex-1 text-lead font-extrabold">NutriSync</p>
        <Link href={path(mode, "/account")} aria-label="Account" className="rounded-full">
          <Avatar look={look} name={name} />
        </Link>
      </header>

      <aside className="glass sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-1 self-start border-r border-line/60 p-5 lg:flex">
        <p className="mb-6 flex items-center gap-3 text-lead font-extrabold"><Logo size={38} />NutriSync</p>
        <nav aria-label="Main" className="grid gap-1">{items.map((i) => link(i, false))}</nav>
        <div className="mt-auto flex items-center gap-3">
          <Avatar look={look} name={name} />
          <p className="min-w-0 leading-tight">
            <span className="block font-extrabold">{name}</span>
            <span className="text-small text-muted">{ROLE_LABEL[role]}</span>
          </p>
        </div>
      </aside>

      <main id="main" className="mx-auto w-full min-w-0 max-w-5xl px-5 pb-32 pt-6 lg:px-10 lg:pb-16 lg:pt-10">{children}</main>

      <nav aria-label="Main" className="glass fixed inset-x-3 bottom-3 z-20 flex gap-1 rounded-full border border-white p-1.5 shadow-[0_10px_30px_rgb(58_31_46/0.18)] lg:hidden">
        {main.map((i) => link(i, true))}
      </nav>
    </div>
  );
}
