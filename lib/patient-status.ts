// How the patient list is arranged: by ward, and within a ward by who needs attention.
export type Place = { ward: string; room: string; /** Expected, not yet confirmed by the ward. */ coming: boolean };
export type Flags = { vital: number; held: number; noPlan: boolean; reports: number; missed: number };

/** Most urgent first: a reading over its limit, a held meal, no plan, something unavailable, something unmarked. */
const ranks = (f: Flags) => [f.vital, f.held, Number(f.noPlan), f.reports, f.missed];
const byUrgency = (a: Flags, b: Flags) => {
  const [x, y] = [ranks(a), ranks(b)];
  const i = x.findIndex((v, n) => v !== y[n]);
  return i < 0 ? 0 : y[i] - x[i];
};
const natural = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });

export function groupByWard<T extends { id: string; name: string }>(patients: T[], places: Map<string, Place>, flags: (id: string) => Flags) {
  const groups = new Map<string, T[]>();
  for (const p of patients) {
    const title = places.get(p.id)?.ward ?? "";
    groups.set(title, [...(groups.get(title) ?? []), p]);
  }
  return [...groups.entries()]
    // People at home have no ward, and go last.
    .sort(([a], [b]) => Number(!a) - Number(!b) || natural(a, b))
    .map(([title, list]) => ({
      title: title || "At home",
      patients: list.sort((a, b) =>
        byUrgency(flags(a.id), flags(b.id)) || natural(places.get(a.id)?.room ?? "", places.get(b.id)?.room ?? "") || natural(a.name, b.name)),
    }));
}
