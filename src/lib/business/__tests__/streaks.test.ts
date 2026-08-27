import { describe, it, expect } from "vitest";
import { computeStreak, computeHabitStreakWithLoader } from "../streaks";
import type { Habit } from "../../db/types";

describe("computeStreak (pure)", () => {
  it("counts leading consecutive fulfilled periods", () => {
    expect(computeStreak([true, true, true, false, true])).toBe(3);
  });

  it("is 0 when the most recent closed period was not fulfilled", () => {
    expect(computeStreak([false, true, true])).toBe(0);
  });

  it("is 0 for no history", () => {
    expect(computeStreak([])).toBe(0);
  });
});

/** Minimal weekly boolean habit for the loader-based walk. */
function weeklyHabit(): Habit {
  return {
    id: "h1",
    title: "Run",
    quote: null,
    categoryId: null,
    iconId: "run",
    color: "#B5EAD7",
    valueType: "boolean",
    numericUnit: null,
    numericThreshold: null,
    thresholdComparator: null,
    thresholdMode: null,
    recurrencePeriod: "week",
    recurrenceTimes: 1,
    manualWeekdays: null,
    endDate: null,
    reminderHours: null,
    status: "active",
    archivedAt: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

describe("computeHabitStreakWithLoader (natural closed periods only – requirement 8bis.3)", () => {
  it("counts consecutive fulfilled closed weeks and ignores the in-progress week", async () => {
    // "now" is Thu 2026-08-27 → the in-progress week is Aug 24-30 (never counted).
    const now = new Date(2026, 7, 27);
    // Fulfilled in the two most recent CLOSED weeks (start Mon 2026-08-17 and 2026-08-10).
    const fulfilledWeekStarts = new Set(["2026-08-17", "2026-08-10"]);

    const streak = await computeHabitStreakWithLoader(weeklyHabit(), now, async (fromISO) => {
      if (fulfilledWeekStarts.has(fromISO)) {
        return [{ id: `rec-${fromISO}`, date: fromISO, value: 1, createdAt: `${fromISO}T10:00:00.000Z` }];
      }
      return [];
    });

    expect(streak).toBe(2);
  });

  it("returns 0 when the most recent closed week was not fulfilled, even if the current week has activity", async () => {
    const now = new Date(2026, 7, 27);
    // Only the in-progress week (Aug 24-30) has a record; the last closed week (Aug 17-23) is empty.
    const streak = await computeHabitStreakWithLoader(weeklyHabit(), now, async (fromISO) => {
      if (fromISO === "2026-08-24") {
        return [{ id: "cur", date: "2026-08-27", value: 1, createdAt: "2026-08-27T10:00:00.000Z" }];
      }
      return [];
    });
    expect(streak).toBe(0);
  });
});
