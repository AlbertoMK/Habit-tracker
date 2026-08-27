import { describe, it, expect } from "vitest";
import { formatClockTime, isReminderDue } from "../reminders";

describe("formatClockTime", () => {
  it("formats local hours/minutes as zero-padded HH:MM", () => {
    expect(formatClockTime(new Date("2026-08-27T09:05:00"))).toBe("09:05");
    expect(formatClockTime(new Date("2026-08-27T18:30:00"))).toBe("18:30");
    expect(formatClockTime(new Date("2026-08-27T00:00:00"))).toBe("00:00");
  });
});

describe("isReminderDue", () => {
  it("is due when a configured time is at or before the current time", () => {
    expect(isReminderDue(["09:00"], "09:00")).toBe(true); // exact match
    expect(isReminderDue(["09:00"], "10:30")).toBe(true); // already passed
    expect(isReminderDue(["08:00", "20:00"], "12:00")).toBe(true); // one of several passed
  });

  it("is NOT due when all configured times are still in the future", () => {
    expect(isReminderDue(["20:00"], "12:00")).toBe(false);
    expect(isReminderDue(["18:00", "21:30"], "17:59")).toBe(false);
  });

  it("is never due for empty or null configurations", () => {
    expect(isReminderDue(null, "12:00")).toBe(false);
    expect(isReminderDue([], "12:00")).toBe(false);
  });
});
