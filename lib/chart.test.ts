import { describe, expect, it } from "vitest";
import { plot } from "./chart";

const size = { width: 100, height: 50, pad: 0 };
const row = (at: number, value?: number) => ({ at: new Date(at * 3_600_000).toISOString(), value });

describe("plotting one vital sign", () => {
  it("places readings by time, oldest at the left, higher values higher up", () => {
    const chart = plot([row(4, 40), row(0, 36), row(1, 38)], {}, size)!;
    expect(chart.points.map((p) => [p.x, p.value])).toEqual([[0, 36], [25, 38], [100, 40]]);
    expect(chart.points[0].y).toBeGreaterThan(chart.points[2].y);
  });

  it("keeps the limits inside the picture and marks readings beyond them", () => {
    const chart = plot([row(0, 37), row(1, 38.4)], { min: 35, max: 38 }, size)!;
    expect(chart.points.map((p) => p.over)).toEqual([false, true]);
    expect(chart.limits.map((l) => l.value)).toEqual([38, 35]);
    expect(chart.limits.every((l) => l.y >= 0 && l.y <= 50)).toBe(true);
  });

  it("marks a reading below the lowest, and counts one on the limit as within it", () => {
    const chart = plot([row(0, 89), row(1, 90), row(2, 140)], { min: 90, max: 140 }, size)!;
    expect(chart.points.map((p) => p.over)).toEqual([true, false, false]);
  });

  it("skips times with no reading, and draws nothing from fewer than two", () => {
    expect(plot([row(0, 37), row(1), row(2, 37)], {}, size)!.points).toHaveLength(2);
    expect(plot([row(0, 37), row(1)], {}, size)).toBeNull();
    expect(plot([], {}, size)).toBeNull();
  });

  it("copes with readings that are all the same", () => {
    const chart = plot([row(0, 80), row(1, 80)], {}, size)!;
    expect(chart.points.every((p) => Number.isFinite(p.y))).toBe(true);
  });
});
