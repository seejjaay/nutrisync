import Link from "next/link";
import { path, type Mode } from "@/lib/mode";
import type { Patient } from "@/lib/types";

/** A caregiver chooses whose day they are looking at. */
export function PatientSwitcher({ mode, page, patients, chosen }: { mode: Mode; page: string; patients: Patient[]; chosen: string }) {
  return (
    <nav aria-label="Who you care for" className="mb-5 flex flex-wrap items-center gap-2">
      <span className="text-muted">Caring for</span>
      {patients.map((p) => (
        <Link key={p.id} href={path(mode, `${page}?patient=${p.id}`)} aria-current={p.id === chosen ? "true" : undefined}
          className={`btn btn-small ${p.id === chosen ? "btn-primary" : ""}`}>{p.name}</Link>
      ))}
    </nav>
  );
}
