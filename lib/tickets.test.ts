import { describe, expect, it } from "vitest";
import { cleanRoutine, dietOf, type Routine } from "./routine";
import { mealSlots, noticeOut } from "./tickets";

const meal = (time: string, days = [0, 1, 2, 3, 4, 5, 6]) => ({
  id: "00000000-0000-4000-8000-000000000001", kind: "meal" as const, meal: "Snack" as const, time, days,
  foods: [{ foodId: "banana", servings: 1 }], start: "2026-01-01", end: "", note: "",
});
const plan = (over: Partial<Routine> = {}): Routine => ({
  prescribedBy: "", prescribedOn: "", notes: "", targets: { calories: null, sugarG: null, sodiumMg: null }, items: [meal("12:00")], ...over,
});
const at = (when: string) => Date.parse(`${when}:00+08:00`);

describe("the one-hour notice", () => {
  it("is out at 60 minutes and not at 61", () => {
    expect(noticeOut(at("2026-12-28T12:00"), at("2026-12-28T11:00"))).toBe(true);
    expect(noticeOut(at("2026-12-28T12:00"), at("2026-12-28T10:59"))).toBe(false);
  });
  it("reaches across midnight", () => {
    const slots = mealSlots(plan({ items: [meal("00:20")] }), at("2026-12-27T23:20"), at("2026-12-28T00:20"));
    expect(slots.map((s) => `${s.date} ${s.time}`)).toEqual(["2026-12-28 00:20"]);
    expect(noticeOut(slots[0].at, at("2026-12-27T23:20"))).toBe(true);
  });
  it("only lists meals inside the window, on their own weekdays", () => {
    const list = (p: Routine) => mealSlots(p, at("2026-12-28T00:00"), at("2026-12-29T23:59")).map((s) => s.date);
    expect(list(plan())).toEqual(["2026-12-28", "2026-12-29"]);
    expect(list(plan({ items: [meal("12:00", [1])] }))).toEqual(["2026-12-28"]);
  });
  it("lists no meals for someone not fed by mouth", () => {
    expect(mealSlots(plan({ feeding: ["tube"] }), at("2026-12-28T00:00"), at("2026-12-28T23:59"))).toEqual([]);
  });
});

describe("diet and feeding method", () => {
  it("treats plans from before these fields as fed by mouth with no diet named", () => {
    expect(dietOf(plan())).toEqual({ diet: "", restrictions: [], feeding: ["oral"] });
  });
  it("keeps what was entered, tidied", () => {
    const r = cleanRoutine({ ...plan(), diet: "  Low  salt ", restrictions: ["Soft food", " soft food", ""], feeding: ["iv", "oral", "oral"] }, []);
    expect(r.ok && dietOf(r.routine)).toEqual({ diet: "Low salt", restrictions: ["Soft food"], feeding: ["oral", "iv"] });
  });
  it("refuses meals for someone who can't eat by mouth, and a plan with no feeding method", () => {
    expect(cleanRoutine({ ...plan(), feeding: ["tube"] }, []).ok).toBe(false);
    expect(cleanRoutine({ ...plan(), items: [], feeding: ["tube"] }, []).ok).toBe(true);
    expect(cleanRoutine({ ...plan(), feeding: [] }, []).ok).toBe(false);
    expect(cleanRoutine({ ...plan(), feeding: ["nose"] }, []).ok).toBe(false);
  });
});
