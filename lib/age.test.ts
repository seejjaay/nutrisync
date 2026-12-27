import { describe, expect, it } from "vitest";
import { ageOn, isAdult, manilaDate } from "./age";

describe("age", () => {
  it("uses the Manila date, not UTC", () => {
    // 17:00 UTC on Dec 27 is already Dec 28 in Manila.
    expect(manilaDate(new Date("2026-12-27T17:00:00Z"))).toBe("2026-12-28");
  });
  it("turns a year older on the birthday, not before", () => {
    expect(ageOn("2008-12-28", "2026-12-27")).toBe(17);
    expect(ageOn("2008-12-28", "2026-12-28")).toBe(18);
  });
  it("treats 18 as an adult and 17 as not", () => {
    expect(isAdult("2008-12-27", "2026-12-27")).toBe(true);
    expect(isAdult("2008-12-28", "2026-12-27")).toBe(false);
  });
});
