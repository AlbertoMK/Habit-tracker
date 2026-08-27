import { describe, it, expect } from "vitest";
import { getPeriodBounds, isPeriodClosed, monthElapsedFraction, daysInPeriod } from "../periods";

describe("getPeriodBounds", () => {
  const thursday = new Date(2026, 7, 27); // 2026-08-27

  it("day period", () => {
    const b = getPeriodBounds("day", thursday);
    expect(b.key).toBe("2026-08-27");
    expect(b.startISO).toBe("2026-08-27");
    expect(b.endISO).toBe("2026-08-27");
  });

  it("week period is Monday..Sunday (L-D)", () => {
    const b = getPeriodBounds("week", thursday);
    expect(b.startISO).toBe("2026-08-24");
    expect(b.endISO).toBe("2026-08-30");
    expect(b.key).toMatch(/^\d{4}-W\d{2}$/);
    expect(daysInPeriod(b)).toHaveLength(7);
  });

  it("month period is the calendar month", () => {
    const b = getPeriodBounds("month", thursday);
    expect(b.key).toBe("2026-08");
    expect(b.startISO).toBe("2026-08-01");
    expect(b.endISO).toBe("2026-08-31");
  });
});

describe("isPeriodClosed", () => {
  it("is false for the in-progress period and true once it has ended", () => {
    const b = getPeriodBounds("week", new Date(2026, 7, 27));
    expect(isPeriodClosed(b, new Date(2026, 7, 27))).toBe(false);
    expect(isPeriodClosed(b, new Date(2026, 8, 1))).toBe(true);
  });
});

describe("monthElapsedFraction", () => {
  it("is dayOfMonth / daysInMonth", () => {
    expect(monthElapsedFraction(new Date(2026, 7, 31))).toBeCloseTo(31 / 31, 5); // last day of Aug
    expect(monthElapsedFraction(new Date(2026, 7, 1))).toBeCloseTo(1 / 31, 5);
  });
});
