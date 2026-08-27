import { describe, it, expect } from "vitest";
import {
  computePeriodStatus,
  type ComplianceHabit,
  type ComplianceRecord,
} from "../compliance";

/** Builds a ComplianceHabit with sensible defaults for terse test cases. */
function habit(overrides: Partial<ComplianceHabit>): ComplianceHabit {
  return {
    id: "h1",
    valueType: "boolean",
    numericThreshold: null,
    thresholdComparator: null,
    thresholdMode: null,
    recurrencePeriod: "week",
    recurrenceTimes: 1,
    ...overrides,
  };
}

let recSeq = 0;
function rec(date: string, value: number): ComplianceRecord {
  recSeq += 1;
  return { id: `r${recSeq}`, date, value, createdAt: `2026-08-27T00:00:00.${String(recSeq).padStart(3, "0")}Z` };
}

// A Thursday; its natural ISO week is Mon 2026-08-24 .. Sun 2026-08-30.
const REF = new Date(2026, 7, 27);
// A "now" far in the future so periods evaluate as closed when needed.
const FUTURE = new Date(2026, 8, 15);

describe("computePeriodStatus – natural periods", () => {
  it("computes a single daily occurrence for a daily habit", () => {
    const status = computePeriodStatus(
      habit({ recurrencePeriod: "day", recurrenceTimes: 1 }),
      [rec("2026-08-27", 1)],
      REF,
    );
    expect(status.period).toBe("day");
    expect(status.targetTimes).toBe(1);
    expect(status.periodKey).toBe("2026-08-27");
    expect(status.fulfilled).toBe(true);
  });

  it("computes L-D week bounds", () => {
    const status = computePeriodStatus(habit({}), [], REF);
    expect(status.periodStartISO).toBe("2026-08-24"); // Monday
    expect(status.periodEndISO).toBe("2026-08-30"); // Sunday
  });

  it("marks the in-progress period as not closed but a past period as closed", () => {
    const open = computePeriodStatus(habit({}), [], REF, REF);
    expect(open.isClosed).toBe(false);
    const closed = computePeriodStatus(habit({}), [], REF, FUTURE);
    expect(closed.isClosed).toBe(true);
  });
});

describe("computePeriodStatus – boolean", () => {
  it("fulfilled once there are >= X completed records", () => {
    const h = habit({ valueType: "boolean", recurrenceTimes: 3 });
    const status = computePeriodStatus(h, [rec("2026-08-24", 1), rec("2026-08-26", 1), rec("2026-08-28", 1)], REF);
    expect(status.meetingCount).toBe(3);
    expect(status.fulfilled).toBe(true);
    expect(status.progressRatio).toBe(1);
  });

  it("not fulfilled with fewer completions; progress is partial", () => {
    const h = habit({ valueType: "boolean", recurrenceTimes: 3 });
    const status = computePeriodStatus(h, [rec("2026-08-24", 1), rec("2026-08-26", 1)], REF);
    expect(status.fulfilled).toBe(false);
    expect(status.progressRatio).toBeCloseTo(2 / 3, 5);
  });
});

describe("computePeriodStatus – numeric accumulated", () => {
  const base = habit({
    valueType: "numeric",
    numericThreshold: 5,
    thresholdComparator: "min",
    thresholdMode: "accumulated",
    recurrenceTimes: 3,
  });

  it("min: fulfilled when the SUM reaches the threshold regardless of individual sizes", () => {
    const status = computePeriodStatus(base, [rec("2026-08-24", 2), rec("2026-08-26", 2), rec("2026-08-28", 2)], REF);
    expect(status.accumulatedValue).toBe(6);
    expect(status.fulfilled).toBe(true);
    // All records contribute to the sum → all counted in period.
    expect(status.recordFlags.every((f) => f.countedInPeriod)).toBe(true);
  });

  it("min: partial progress when the sum falls short", () => {
    const status = computePeriodStatus(base, [rec("2026-08-24", 2), rec("2026-08-26", 2)], REF);
    expect(status.fulfilled).toBe(false);
    expect(status.progressRatio).toBeCloseTo(4 / 5, 5);
  });

  it("max: fulfilled while the sum stays at/under the threshold", () => {
    const h = habit({
      valueType: "numeric",
      numericThreshold: 3,
      thresholdComparator: "max",
      thresholdMode: "accumulated",
      recurrenceTimes: 3,
    });
    const under = computePeriodStatus(h, [rec("2026-08-24", 1), rec("2026-08-26", 1)], REF);
    expect(under.fulfilled).toBe(true);
    const over = computePeriodStatus(h, [rec("2026-08-24", 2), rec("2026-08-26", 2)], REF);
    expect(over.fulfilled).toBe(false);
    expect(over.progressRatio).toBeCloseTo(3 / 4, 5); // closer to threshold from above scores higher
  });
});

describe("computePeriodStatus – numeric individual (excess handling)", () => {
  const base = habit({
    valueType: "numeric",
    numericThreshold: 5,
    thresholdComparator: "min",
    thresholdMode: "individual",
    recurrenceTimes: 2,
  });

  it("fulfilled once X individual records meet the threshold; excess meeting records are not counted", () => {
    // Three records meet (>=5), one does not (3). Only the first 2 meeting records count.
    const records = [
      rec("2026-08-24", 6),
      rec("2026-08-25", 3), // does not meet
      rec("2026-08-26", 7),
      rec("2026-08-28", 8), // excess meeting record
    ];
    const status = computePeriodStatus(base, records, REF);
    expect(status.meetingCount).toBe(2);
    expect(status.fulfilled).toBe(true);

    const flagById = new Map(status.recordFlags.map((f) => [f.recordId, f]));
    // The 4th record (id r?) is the excess one — locate the last meeting record.
    const meeting = status.recordFlags.filter((f) => f.meetsThreshold);
    expect(meeting).toHaveLength(3);
    // First two meeting → counted; the third meeting → excess (countedInPeriod false).
    expect(meeting[0].countedInPeriod).toBe(true);
    expect(meeting[1].countedInPeriod).toBe(true);
    expect(meeting[2].countedInPeriod).toBe(false);
    // Non-meeting record stays visible/counted (not an excess record).
    const nonMeeting = status.recordFlags.find((f) => !f.meetsThreshold)!;
    expect(flagById.get(nonMeeting.recordId)!.countedInPeriod).toBe(true);
  });

  it("not fulfilled when fewer than X records meet the threshold", () => {
    const status = computePeriodStatus(base, [rec("2026-08-24", 6), rec("2026-08-26", 3)], REF);
    expect(status.meetingCount).toBe(1);
    expect(status.fulfilled).toBe(false);
    expect(status.progressRatio).toBeCloseTo(1 / 2, 5);
  });
});

describe("computePeriodStatus – free/unplanned records", () => {
  it("counts records with no task exactly like planned-task records", () => {
    // ComplianceRecord carries no taskId; both planned and free records are treated identically.
    const h = habit({ valueType: "boolean", recurrenceTimes: 2 });
    const status = computePeriodStatus(h, [rec("2026-08-24", 1), rec("2026-08-29", 1)], REF);
    expect(status.fulfilled).toBe(true);
  });

  it("ignores records outside the natural period", () => {
    const h = habit({ valueType: "boolean", recurrenceTimes: 1 });
    // 2026-08-31 is the following week (Monday), must not count for the REF week.
    const status = computePeriodStatus(h, [rec("2026-08-31", 1)], REF);
    expect(status.fulfilled).toBe(false);
  });
});
