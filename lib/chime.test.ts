import { describe, expect, it } from "vitest";
import { hasNew } from "./chime";

describe("when the station should chime", () => {
  it("stays quiet on the first look, however much is waiting", () => {
    expect(hasNew(null, ["a", "b"])).toBe(false);
  });

  it("chimes for a notice it hasn't seen", () => {
    expect(hasNew(new Set(["a"]), ["a", "b"])).toBe(true);
  });

  it("stays quiet when nothing is new, or notices only leave", () => {
    expect(hasNew(new Set(["a", "b"]), ["b", "a"])).toBe(false);
    expect(hasNew(new Set(["a", "b"]), [])).toBe(false);
  });
});
