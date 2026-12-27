import { describe, expect, it } from "vitest";
import { path, route, withoutMode } from "./mode";

describe("addresses", () => {
  it("sends plain addresses to real mode", () => {
    expect(route("/", true)).toBe("/real");
    expect(route("/patients/1", true)).toBe("/real/patients/1");
  });
  it("leaves demo addresses alone while demo mode is on", () => {
    expect(route("/demo", true)).toBeNull();
    expect(route("/demo/patients", true)).toBeNull();
  });
  it("hides demo addresses when demo mode is off", () => {
    expect(route("/demo", false)).toBe("/404");
    expect(route("/demo/today", false)).toBe("/404");
  });
  it("does not let anyone ask for the internal real address", () => {
    expect(route("/real", true)).toBe("/404");
    expect(route("/real/today", true)).toBe("/404");
  });
  it("treats a look-alike such as /demos as a real address", () => {
    expect(route("/demos", true)).toBe("/real/demos");
  });
  it("builds links for each mode", () => {
    expect(path("real", "/today")).toBe("/today");
    expect(path("demo", "/today")).toBe("/demo/today");
    expect(path("demo", "/")).toBe("/demo");
  });
  it("strips the mode so the menu can tell which page is open", () => {
    expect(withoutMode("/demo/patients")).toBe("/patients");
    expect(withoutMode("/real/patients")).toBe("/patients");
    expect(withoutMode("/demo")).toBe("/");
  });
});
