import { describe, expect, it } from "vitest";
import { faceFor } from "./faces";

describe("the picture shown for someone", () => {
  it("matches the sample people's gender", () => {
    expect(faceFor("doctor", "Dr. Elena Reyes")).toBe("dietitian");
    expect(faceFor("doctor", "Dr. Anna Sy")).toBe("dietitian");
    expect(faceFor("doctor", "Dr. Marco Villanueva")).toBe("doctor");
    expect(faceFor("nurse", "Ben Cruz, RN")).toBe("doctor");
    expect(faceFor("patient", "Andres Bautista")).toBe("man");
    expect(faceFor("patient", "Noel Garcia")).toBe("man");
    expect(faceFor("caregiver", "Ramon Aquino")).toBe("man");
    for (const [look, name] of [["patient", "Teresa Navarro"], ["nurse", "Joy Santos, RN"], ["caregiver", "Liza Dela Cruz"]] as const) expect(faceFor(look, name)).toBe(look);
  });

  it("is the role's picture for anyone else, and a child stays a child", () => {
    expect(faceFor("doctor", "Someone New")).toBe("doctor");
    expect(faceFor("patient")).toBe("patient");
    expect(faceFor("child", "Miko Aquino")).toBe("child");
  });
});
