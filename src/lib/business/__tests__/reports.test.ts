import { describe, it, expect } from "vitest";
import {
  DAILY_COMPARISON_DAYS,
  aggregateBucketCompletions,
  aggregateCompletions,
  computeCompletionRate,
  computeReportBuckets,
  type Completion,
} from "../reports";

describe("computeCompletionRate", () => {
  it("counts completed tasks over the total", () => {
    const result = computeCompletionRate([
      { status: "completed" },
      { status: "pending" },
      { status: "failed" },
      { status: "completed" },
    ]);
    expect(result).toEqual({ total: 4, completed: 2, rate: 0.5 });
  });

  it("returns a zero rate when nothing was planned", () => {
    expect(computeCompletionRate([])).toEqual({ total: 0, completed: 0, rate: 0 });
  });
});

describe("aggregateCompletions", () => {
  it("sums totals and completed, recomputing the rate", () => {
    const parts: Completion[] = [
      { total: 2, completed: 1, rate: 0.5 },
      { total: 3, completed: 3, rate: 1 },
    ];
    expect(aggregateCompletions(parts)).toEqual({ total: 5, completed: 4, rate: 0.8 });
  });

  it("is zero for an empty input", () => {
    expect(aggregateCompletions([])).toEqual({ total: 0, completed: 0, rate: 0 });
  });
});

describe("aggregateBucketCompletions", () => {
  it("aggregates aligned per-habit bucket arrays column-wise", () => {
    const habitA: Completion[] = [
      { total: 1, completed: 1, rate: 1 },
      { total: 2, completed: 0, rate: 0 },
    ];
    const habitB: Completion[] = [
      { total: 3, completed: 0, rate: 0 },
      { total: 2, completed: 2, rate: 1 },
    ];
    const result = aggregateBucketCompletions([habitA, habitB], 2);
    expect(result[0]).toEqual({ total: 4, completed: 1, rate: 0.25 });
    expect(result[1]).toEqual({ total: 4, completed: 2, rate: 0.5 });
  });

  it("returns zeroed buckets when there are no rows", () => {
    const result = aggregateBucketCompletions([], 3);
    expect(result).toHaveLength(3);
    expect(result.every((c) => c.total === 0 && c.rate === 0)).toBe(true);
  });
});

describe("computeReportBuckets", () => {
  const now = new Date("2026-08-27T12:00:00"); // a Thursday

  it("daily → the last 5 calendar days, chronological, current last", () => {
    const buckets = computeReportBuckets("daily", now);
    expect(buckets).toHaveLength(DAILY_COMPARISON_DAYS);
    expect(buckets[0].startISO).toBe("2026-08-23");
    expect(buckets[4].startISO).toBe("2026-08-27");
    expect(buckets[4].isCurrent).toBe(true);
    // Each daily bucket spans a single day.
    expect(buckets[0].startISO).toBe(buckets[0].endISO);
    // Labels are DD/MM.
    expect(buckets[4].label).toBe("27/08");
  });

  it("weekly → previous natural week then current natural week (Mon–Sun)", () => {
    const buckets = computeReportBuckets("weekly", now);
    expect(buckets).toHaveLength(2);
    expect(buckets[0].isCurrent).toBe(false);
    expect(buckets[1].isCurrent).toBe(true);
    // Current week containing Thu 2026-08-27 starts Mon 2026-08-24 and ends Sun 2026-08-30.
    expect(buckets[1].startISO).toBe("2026-08-24");
    expect(buckets[1].endISO).toBe("2026-08-30");
    // Previous week ends the day before the current week starts.
    expect(buckets[0].endISO).toBe("2026-08-23");
  });

  it("monthly → previous month then current month", () => {
    const buckets = computeReportBuckets("monthly", now);
    expect(buckets).toHaveLength(2);
    expect(buckets[0].startISO).toBe("2026-07-01");
    expect(buckets[0].endISO).toBe("2026-07-31");
    expect(buckets[1].startISO).toBe("2026-08-01");
    expect(buckets[1].endISO).toBe("2026-08-31");
    expect(buckets[1].isCurrent).toBe(true);
  });
});
