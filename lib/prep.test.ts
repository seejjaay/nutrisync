import { describe, expect, it } from "vitest";
import { prepGroups } from "./prep";

const tray = (meal: string, date: string, at: number, diet: string, extra: { ready?: string; hold?: object } = {}) =>
  ({ meal, date, at, time: "12:00", diet, ready: extra.ready ?? "", hold: extra.hold ?? null });

describe("what the kitchen has to make", () => {
  it("is grouped by mealtime, soonest first", () => {
    const groups = prepGroups([tray("Lunch", "2026-12-28", 30, ""), tray("Snack", "2026-12-27", 10, "Low salt"), tray("Lunch", "2026-12-28", 40, "")]);
    expect(groups.map((g) => [g.meal, g.date, g.tickets.length])).toEqual([["Snack", "2026-12-27", 1], ["Lunch", "2026-12-28", 2]]);
  });

  it("says how many trays of each diet, and how many are held or ready", () => {
    const [group] = prepGroups([
      tray("Lunch", "d", 1, "Low salt"), tray("Lunch", "d", 2, "Diabetic", { ready: "Dante" }),
      tray("Lunch", "d", 3, "Low salt", { hold: {} }), tray("Lunch", "d", 4, ""),
    ]);
    expect(group.summary).toBe("4 trays: 2 Low salt, 1 Diabetic, 1 with no set diet. 1 on hold. 1 ready.");
  });

  it("speaks of one tray as one", () => {
    expect(prepGroups([tray("Snack", "d", 1, "Diabetic")])[0].summary).toBe("1 tray: 1 Diabetic.");
  });
});
