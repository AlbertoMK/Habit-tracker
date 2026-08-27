/**
 * Natural-period date helpers (requirement 1.2).
 *
 * All periods are computed as *natural* calendar periods, never rolling windows:
 *  - day   → the calendar day
 *  - week  → Monday..Sunday (ISO week, L-D)
 *  - month → the calendar month
 *
 * Dates are handled as local `Date` objects and serialized as `YYYY-MM-DD` strings
 * (`toISODate`). We rely on date-fns for all calendar math instead of hand-rolling it.
 */
import {
  startOfDay,
  endOfDay,
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  format,
  parseISO,
  isWithinInterval,
  eachDayOfInterval,
  getDate,
  getDaysInMonth,
} from "date-fns";
import type { RecurrencePeriod } from "../db/types";

/** date-fns option: weeks start on Monday (ISO / requirement L-D). */
const WEEK_STARTS_ON_MONDAY = { weekStartsOn: 1 } as const;

export interface PeriodBounds {
  period: RecurrencePeriod;
  /** Stable key: "YYYY-MM-DD" (day), "RRRR-Www" (week), "YYYY-MM" (month). */
  key: string;
  start: Date;
  end: Date;
  /** Inclusive ISO date bounds ("YYYY-MM-DD") for SQL range queries. */
  startISO: string;
  endISO: string;
}

export function toISODate(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

export function fromISODate(iso: string): Date {
  // parseISO on a date-only string yields local midnight, matching toISODate's local semantics.
  return startOfDay(parseISO(iso));
}

/**
 * Computes the natural period bounds (and stable key) that contain `date` for the given period.
 */
export function getPeriodBounds(period: RecurrencePeriod, date: Date): PeriodBounds {
  let start: Date;
  let end: Date;
  let key: string;

  switch (period) {
    case "day":
      start = startOfDay(date);
      end = endOfDay(date);
      key = format(date, "yyyy-MM-dd");
      break;
    case "week":
      start = startOfWeek(date, WEEK_STARTS_ON_MONDAY);
      end = endOfWeek(date, WEEK_STARTS_ON_MONDAY);
      // RRRR = ISO week-numbering year, ww = ISO week number → e.g. "2026-W35".
      key = format(date, "RRRR-'W'ww");
      break;
    case "month":
      start = startOfMonth(date);
      end = endOfMonth(date);
      key = format(date, "yyyy-MM");
      break;
  }

  return { period, key, start, end, startISO: toISODate(start), endISO: toISODate(end) };
}

/** Returns every calendar day (as ISO date strings) contained in the period. */
export function daysInPeriod(bounds: PeriodBounds): string[] {
  return eachDayOfInterval({ start: bounds.start, end: bounds.end }).map(toISODate);
}

/** True if `isoDate` falls inside the (inclusive) period bounds. */
export function isDateInPeriod(isoDate: string, bounds: PeriodBounds): boolean {
  const d = fromISODate(isoDate);
  return isWithinInterval(d, { start: startOfDay(bounds.start), end: endOfDay(bounds.end) });
}

/**
 * True once the whole period has ended relative to `now` (i.e. it is a closed/past period).
 * The in-progress period is never closed (requirement 8bis.3).
 */
export function isPeriodClosed(bounds: PeriodBounds, now: Date): boolean {
  return startOfDay(now).getTime() > startOfDay(bounds.end).getTime();
}

/**
 * Fraction of the current month already elapsed, in [0,1], used for monthly partial-progress
 * affinity (requirement 6). Day 1 of a 30-day month → 1/30; last day → 1.
 */
export function monthElapsedFraction(date: Date): number {
  const dayOfMonth = getDate(date);
  const totalDays = getDaysInMonth(date);
  return dayOfMonth / totalDays;
}
