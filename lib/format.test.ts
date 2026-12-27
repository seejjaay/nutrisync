import { describe, expect, it } from "vitest";
import { firstName } from "./format";

describe("short names", () => {
  it("uses the first name", () => {
    expect(firstName("Rosa Dela Cruz")).toBe("Rosa");
    expect(firstName("Carla Mendoza, RN")).toBe("Carla");
  });
  it("keeps a doctor's title with the surname, never the title alone", () => {
    expect(firstName("Dr. Elena Reyes")).toBe("Dr. Reyes");
    expect(firstName("Dr Marco Villanueva")).toBe("Dr. Villanueva");
    expect(firstName("Dr. Reyes")).toBe("Dr. Reyes");
  });
});
