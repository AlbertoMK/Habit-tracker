import { describe, it, expect } from "vitest";
import {
  AFFINITY_WINDOW_DAYS,
  computeMonthPartialScore,
  computeHabitAffinity,
  computeGlobalAffinity,
} from "../affinity";

describe("affinity constants", () => {
  it("uses a 14-day window", () => {
    expect(AFFINITY_WINDOW_DAYS).toBe(14);
  });
});

describe("computeMonthPartialScore (month not yet closed – requirement 6)", () => {
  it("rewards being ahead of pace, capped at 1", () => {
    // 50% of the month elapsed, 60% of the objective done → 0.6/0.5 = 1.2 → capped 1.
    expect(computeMonthPartialScore(0.6, 0.5)).toBe(1);
  });

  it("scores below 1 when behind pace", () => {
    // 50% elapsed, 30% done → 0.6.
    expect(computeMonthPartialScore(0.3, 0.5)).toBeCloseTo(0.6, 5);
  });

  it("guards against division by zero at the very start of the month", () => {
    expect(computeMonthPartialScore(0.4, 0)).toBeCloseTo(0.4, 5);
  });
});

describe("computeHabitAffinity", () => {
  it("averages the unit scores", () => {
    expect(computeHabitAffinity([1, 0, 1, 1])).toBeCloseTo(0.75, 5);
  });

  it("returns null when there is nothing evaluable", () => {
    expect(computeHabitAffinity([])).toBeNull();
  });
});

describe("computeGlobalAffinity", () => {
  it("averages per-habit affinities, ignoring habits with no data (null)", () => {
    expect(computeGlobalAffinity([1, 0.5, null])).toBeCloseTo(0.75, 5);
  });

  it("returns null when no habit has data", () => {
    expect(computeGlobalAffinity([null, null])).toBeNull();
  });
});
