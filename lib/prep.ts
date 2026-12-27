// What the kitchen has to make: trays gathered by mealtime, with a count of each diet.
type Tray = { meal: string; date: string; at: number; time: string; diet: string; ready: string; hold: unknown };

export function prepGroups<T extends Tray>(tickets: T[]) {
  const groups = new Map<string, T[]>();
  for (const t of [...tickets].sort((a, b) => a.at - b.at)) {
    const key = `${t.date}-${t.meal}`;
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }
  return [...groups.entries()].map(([key, list]) => {
    const diets = new Map<string, number>();
    for (const t of list) diets.set(t.diet, (diets.get(t.diet) ?? 0) + 1);
    const counts = [...diets.entries()]
      .sort(([a, x], [b, y]) => Number(!a) - Number(!b) || y - x || a.localeCompare(b))
      .map(([diet, n]) => `${n} ${diet || "with no set diet"}`);
    const held = list.filter((t) => t.hold).length;
    const ready = list.filter((t) => t.ready).length;
    const summary = [`${list.length} ${list.length === 1 ? "tray" : "trays"}: ${counts.join(", ")}`, held && `${held} on hold`, ready && `${ready} ready`]
      .filter(Boolean).join(". ") + ".";
    return { key, meal: list[0].meal, date: list[0].date, time: list[0].time, tickets: list, summary };
  });
}
