import { describe, it, expect } from "vitest";
import {
  pickEvenlyDistributed,
  computeAutoAssignment,
  computeReassignment,
} from "../scheduling";

describe("pickEvenlyDistributed", () => {
  it("spreads 3 across 7 weekdays as Mon/Wed/Fri (requirement 3.1 example)", () => {
    const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    expect(pickEvenlyDistributed(weekdays, 3)).toEqual(["Mon", "Wed", "Fri"]);
  });

  it("returns all items when count >= length", () => {
    expect(pickEvenlyDistributed(["a", "b"], 5)).toEqual(["a", "b"]);
  });

  it("returns empty for non-positive count", () => {
    expect(pickEvenlyDistributed(["a", "b"], 0)).toEqual([]);
  });
});

describe("computeAutoAssignment (3.1)", () => {
  const week = ["2026-08-24", "2026-08-25", "2026-08-26", "2026-08-27", "2026-08-28", "2026-08-29", "2026-08-30"];

  it("assigns a uniform distribution directly when there is no category collision", () => {
    const result = computeAutoAssignment({ targetTimes: 3, candidateDates: week, sameCategoryTaskDates: [] });
    expect(result.status).toBe("assigned");
    if (result.status === "assigned") {
      expect(result.dates).toEqual(["2026-08-24", "2026-08-26", "2026-08-28"]);
    }
  });

  it("assigns around collisions when enough free days remain", () => {
    // Block Mon/Wed/Fri; 4 free days remain (Tue/Thu/Sat/Sun) for 2 reps → collision-free.
    const result = computeAutoAssignment({
      targetTimes: 2,
      candidateDates: week,
      sameCategoryTaskDates: ["2026-08-24", "2026-08-26", "2026-08-28"],
    });
    expect(result.status).toBe("assigned");
    if (result.status === "assigned") {
      expect(result.dates.every((d) => !["2026-08-24", "2026-08-26", "2026-08-28"].includes(d))).toBe(true);
      expect(result.dates).toHaveLength(2);
    }
  });

  it("ANTI-LOOP: requires confirmation exactly once when no collision-free distribution exists", () => {
    // Only Sun is free but we need 2 reps → impossible to avoid overlap.
    const blocked = ["2026-08-24", "2026-08-25", "2026-08-26", "2026-08-27", "2026-08-28", "2026-08-29"];
    const result = computeAutoAssignment({
      targetTimes: 2,
      candidateDates: week,
      sameCategoryTaskDates: blocked,
    });
    expect(result.status).toBe("requires_confirmation");
    if (result.status === "requires_confirmation") {
      expect(result.reason).toBe("category_overlap_unavoidable");
      // Best uniform proposal over ALL candidate days is returned once (no recursion/looping).
      expect(result.proposedDates).toHaveLength(2);
    }
  });

  it("caps the number assigned to the number of available days (one task per day)", () => {
    const result = computeAutoAssignment({
      targetTimes: 5,
      candidateDates: ["2026-08-24", "2026-08-25"],
      sameCategoryTaskDates: [],
    });
    expect(result.status).toBe("assigned");
    if (result.status === "assigned") {
      expect(result.dates).toHaveLength(2);
    }
  });
});

describe("computeReassignment (3.2)", () => {
  const remaining = ["2026-08-28", "2026-08-29", "2026-08-30"];

  it("does NOT apply to daily-recurrence habits", () => {
    const result = computeReassignment({
      recurrencePeriod: "day",
      candidateDates: remaining,
      sameCategoryTaskDates: [],
    });
    expect(result).toEqual({ status: "not_applicable", reason: "daily_recurrence" });
  });

  it("picks the first day avoiding category collision by default", () => {
    const result = computeReassignment({
      recurrencePeriod: "week",
      candidateDates: remaining,
      sameCategoryTaskDates: ["2026-08-28"], // collides → skip to next free day
    });
    expect(result).toEqual({ status: "reassign", date: "2026-08-29", skipsCategoryConstraint: false });
  });

  it("asks to override the category rule when every remaining day collides", () => {
    const result = computeReassignment({
      recurrencePeriod: "week",
      candidateDates: remaining,
      sameCategoryTaskDates: remaining,
    });
    expect(result).toEqual({ status: "requires_category_override", candidateDate: "2026-08-28" });
  });

  it("returns no_slot when there are no remaining days at all", () => {
    const result = computeReassignment({
      recurrencePeriod: "month",
      candidateDates: [],
      sameCategoryTaskDates: [],
    });
    expect(result).toEqual({ status: "no_slot" });
  });
});
