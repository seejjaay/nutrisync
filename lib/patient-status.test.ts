import { describe, expect, it } from "vitest";
import { groupByWard, type Flags } from "./patient-status";

const none: Flags = { vital: 0, held: 0, noPlan: false, reports: 0, missed: 0 };
const people = ["Ana", "Ben", "Carl", "Dina"].map((name) => ({ id: name, name }));
const places = new Map([
  ["Ana", { ward: "Ward 3B", room: "101", coming: false }],
  ["Ben", { ward: "Ward 3A", room: "305", coming: false }],
  ["Carl", { ward: "Ward 3A", room: "302", coming: true }],
]);
const groups = (flags: Record<string, Partial<Flags>> = {}) =>
  groupByWard(people, places, (id) => ({ ...none, ...flags[id] }));
const names = (result: ReturnType<typeof groups>) => result.map((g) => [g.title, g.patients.map((p) => p.name)]);

describe("the patient list", () => {
  it("is grouped by ward, with people at home last, and by room within a ward", () => {
    expect(names(groups())).toEqual([["Ward 3A", ["Carl", "Ben"]], ["Ward 3B", ["Ana"]], ["At home", ["Dina"]]]);
  });

  it("puts whoever needs attention first in their ward", () => {
    expect(names(groups({ Ben: { vital: 1 } }))[0]).toEqual(["Ward 3A", ["Ben", "Carl"]]);
    expect(names(groups({ Ben: { missed: 30 }, Carl: { noPlan: true } }))[0]).toEqual(["Ward 3A", ["Carl", "Ben"]]);
    expect(names(groups({ Ben: { held: 1 }, Carl: { noPlan: true, reports: 5 } }))[0]).toEqual(["Ward 3A", ["Ben", "Carl"]]);
  });

  it("leaves out empty groups", () => {
    expect(groupByWard([people[3]], places, () => none).map((g) => g.title)).toEqual(["At home"]);
  });
});
