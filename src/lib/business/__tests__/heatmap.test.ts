import { describe, it, expect } from "vitest";
import {
  computeHeatmapDays,
  lastNDaysISO,
  recentClosedPeriods,
} from "../heatmap";
import type { ComplianceHabit, ComplianceRecord } from "../compliance";

/** A boolean habit with the given recurrence; sensible defaults for the rest. */
function habit(overrides: Partial<ComplianceHabit> = {}): ComplianceHabit {
  return {
    id: "h1",
    valueType: "boolean",
    numericThreshold: null,
    thresholdComparator: null,
    thresholdMode: null,
    recurrencePeriod: "day",
    recurrenceTimes: 1,
    ...overrides,
  };
}

function rec(date: string, value = 1, id = `r-${date}`): ComplianceRecord {
  return { id, date, value, createdAt: `${date}T10:00:00.000Z` };
}

describe("lastNDaysISO", () => {
  it("returns n ascending days ending today", () => {
    const days = lastNDaysISO(3, new Date(2026, 7, 27)); // Thu 2026-08-27
    expect(days).toEqual(["2026-08-25", "2026-08-26", "2026-08-27"]);
  });
});

describe("computeHeatmapDays — 1×/day habit", () => {
  const now = new Date(2026, 7, 27); // Thu 2026-08-27
  const h = habit({ recurrencePeriod: "day", recurrenceTimes: 1 });

  it("marks a completed past day as met with its state border", () => {
    const cells = computeHeatmapDays(h, [rec("2026-08-25")], new Set(), ["2026-08-25"], now);
    expect(cells[0]).toMatchObject({ state: "met", intensity: 1, periodClosed: true });
  });

  it("marks a planned-but-unrecorded PAST day as failed", () => {
    const cells = computeHeatmapDays(h, [], new Set(["2026-08-25"]), ["2026-08-25"], now);
    expect(cells[0]).toMatchObject({ state: "failed", periodClosed: true });
  });

  it("leaves a day with neither task nor record as no-data", () => {
    const cells = computeHeatmapDays(h, [], new Set(), ["2026-08-25"], now);
    expect(cells[0]).toMatchObject({ state: "no-data" });
  });

  it("keeps a planned FUTURE day (today) as no-data, not failed", () => {
    const cells = computeHeatmapDays(h, [], new Set(["2026-08-27"]), ["2026-08-27"], now);
    expect(cells[0].state).toBe("no-data");
  });
});

describe("computeHeatmapDays — multi-occurrence weekly habit (3×/week)", () => {
  const now = new Date(2026, 7, 27); // Thu 2026-08-27 → current week Mon 24..Sun 30 (open)
  const h = habit({ recurrencePeriod: "week", recurrenceTimes: 3 });

  it("shows partial cumulative intensity and no border while the period is open", () => {
    // Two completions this open week (Mon 24, Tue 25); Thu 27 has no record.
    const records = [rec("2026-08-24"), rec("2026-08-25")];
    const planned = new Set(["2026-08-24", "2026-08-25"]);
    const cells = computeHeatmapDays(h, records, planned, ["2026-08-24", "2026-08-25"], now);

    // Mon: 1/3 achieved so far.
    expect(cells[0]).toMatchObject({ state: "met", periodClosed: false });
    expect(cells[0].intensity).toBeCloseTo(1 / 3, 5);
    // Tue: 2/3 achieved so far → higher intensity, still no border.
    expect(cells[1]).toMatchObject({ state: "met", periodClosed: false });
    expect(cells[1].intensity).toBeCloseTo(2 / 3, 5);
  });

  it("paints a CLOSED fulfilled week's recorded days as met with a border", () => {
    // Previous week Mon 2026-08-17 .. Sun 2026-08-23 with 3 completions → fulfilled.
    const records = [rec("2026-08-17"), rec("2026-08-19"), rec("2026-08-21")];
    const planned = new Set(records.map((r) => r.date));
    const cells = computeHeatmapDays(h, records, planned, ["2026-08-17", "2026-08-19"], now);
    expect(cells[0]).toMatchObject({ state: "met", intensity: 1, periodClosed: true });
    expect(cells[1]).toMatchObject({ state: "met", intensity: 1, periodClosed: true });
  });

  it("paints a CLOSED unfulfilled week's recorded days as failed with a border", () => {
    // Only 1 completion in the closed previous week → not fulfilled (needs 3).
    const records = [rec("2026-08-17")];
    const planned = new Set(["2026-08-17", "2026-08-19"]);
    const cells = computeHeatmapDays(h, records, planned, ["2026-08-17", "2026-08-19"], now);
    // Recorded day → failed (period outcome), planned-missed past day → failed too.
    expect(cells[0]).toMatchObject({ state: "failed", periodClosed: true });
    expect(cells[1]).toMatchObject({ state: "failed", periodClosed: true });
  });
});

describe("computeHeatmapDays — numeric individual habit", () => {
  const now = new Date(2026, 7, 27);
  const h = habit({
    valueType: "numeric",
    numericThreshold: 5,
    thresholdComparator: "min",
    thresholdMode: "individual",
    recurrencePeriod: "day",
    recurrenceTimes: 1,
  });

  it("treats a below-threshold recorded day as failed", () => {
    const cells = computeHeatmapDays(h, [rec("2026-08-25", 3)], new Set(), ["2026-08-25"], now);
    expect(cells[0].state).toBe("failed");
  });

  it("treats an at/above-threshold recorded day as met", () => {
    const cells = computeHeatmapDays(h, [rec("2026-08-25", 6)], new Set(), ["2026-08-25"], now);
    expect(cells[0].state).toBe("met");
  });
});

describe("recentClosedPeriods", () => {
  it("lists the last N closed weeks ascending, excluding the in-progress week", () => {
    const now = new Date(2026, 7, 27); // current week starts Mon 2026-08-24
    const periods = recentClosedPeriods("week", 2, now);
    expect(periods.map((p) => p.startISO)).toEqual(["2026-08-10", "2026-08-17"]);
    // None of them is the in-progress week.
    expect(periods.some((p) => p.startISO === "2026-08-24")).toBe(false);
  });
});
