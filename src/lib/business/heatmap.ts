/**
 * Heatmap / historical-stats helpers (requirements 3, 7 and 7.1).
 *
 * These build on the SAME compliance source of truth ({@link computePeriodStatus}) and
 * period math ({@link getPeriodBounds}/{@link isPeriodClosed}) used everywhere else, so a day's
 * heatmap cell is guaranteed to agree with what the "Hoy"/detail views show. Nothing here
 * recomputes fulfillment on its own.
 *
 * The pure functions carry all the mapping logic (fully unit-testable without a DB); the
 * DB-backed wrappers that feed the views live in `@/lib/server/data`.
 *
 * ── How a day maps to a {@link HeatmapDayCell} (requirement 7.1) ────────────────────────────
 * For each day D of a habit we look at the natural period that contains D:
 *  - No planned task AND no record that day → `no-data` (neutral cell).
 *  - A planned-but-unrecorded day that is already in the past → `failed` (req 7.1 bullet 2).
 *    While the day is still today/future it stays `no-data` (not yet failed).
 *  - 1×/period habits resolve the same day, so a recorded day is `met`/`failed` immediately
 *    with its state border shown (`periodClosed=true`), matching the HeatmapCell contract.
 *  - Multi-occurrence habits, while the period is OPEN, show the habit colour at an intensity
 *    proportional to the repetitions achieved so far in the period (cumulative up to D) and no
 *    state border. Once the period CLOSES, its days are painted with the period outcome
 *    (green `met` if fulfilled, red striped `failed` if not) — exactly the border rule in 7.1.
 */
import { startOfDay, subDays } from "date-fns";
import {
  computePeriodStatus,
  type ComplianceHabit,
  type ComplianceRecord,
} from "./compliance";
import { fromISODate, getPeriodBounds, isPeriodClosed, toISODate } from "./periods";
import type { RecurrencePeriod } from "../db/types";

/** Visual state of a heatmap cell — structurally identical to the component's own union. */
export type HeatmapState = "no-data" | "met" | "failed";

/** One day's resolved heatmap cell data (fed straight into <HeatmapCell/>). */
export interface HeatmapDayCell {
  /** ISO date ("YYYY-MM-DD") this cell represents. */
  dateISO: string;
  state: HeatmapState;
  /** 0..1 fill intensity (cumulative period progress for multi-occurrence habits). */
  intensity: number;
  /** Whether the state border should be shown (period closed, or a resolved 1×/period day). */
  periodClosed: boolean;
}

/** The habit fields the heatmap needs (superset of {@link ComplianceHabit}). */
export type HeatmapHabit = ComplianceHabit;

/** Ascending list of the last `n` calendar days (inclusive of today) as ISO strings. */
export function lastNDaysISO(n: number, now: Date = new Date()): string[] {
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) out.push(toISODate(subDays(now, i)));
  return out;
}

/**
 * Resolves every day in `daysISO` (ascending) to its heatmap cell for `habit`. `records` may be
 * the habit's full history (they are filtered per-period internally); `plannedDates` is the set
 * of ISO dates on which the habit had a planned task (used to detect "expected but missed").
 */
export function computeHeatmapDays(
  habit: HeatmapHabit,
  records: ComplianceRecord[],
  plannedDates: ReadonlySet<string>,
  daysISO: readonly string[],
  now: Date = new Date(),
): HeatmapDayCell[] {
  const single = habit.recurrenceTimes === 1;
  const nowStart = startOfDay(now).getTime();

  return daysISO.map((dISO) => {
    const d = fromISODate(dISO);
    const bounds = getPeriodBounds(habit.recurrencePeriod, d);
    const closed = isPeriodClosed(bounds, now);
    const dayPast = startOfDay(d).getTime() < nowStart;
    const hasRecordDay = records.some((r) => r.date === dISO);
    const hasTask = plannedDates.has(dISO);

    // Truly empty day.
    if (!hasRecordDay && !hasTask) {
      return { dateISO: dISO, state: "no-data", intensity: 0, periodClosed: closed };
    }

    // Cumulative status up to and including D → intensity + whether D's records meet threshold.
    const upToRecords = records.filter((r) => r.date <= dISO);
    const statusUpToD = computePeriodStatus(habit, upToRecords, d, now);
    const metFlagIds = new Set(
      statusUpToD.recordFlags.filter((f) => f.meetsThreshold).map((f) => f.recordId),
    );
    const dayMeetingCount = records.filter((r) => r.date === dISO && metFlagIds.has(r.id)).length;

    if (single) {
      if (hasRecordDay) {
        const met = dayMeetingCount > 0;
        return { dateISO: dISO, state: met ? "met" : "failed", intensity: met ? 1 : 0, periodClosed: true };
      }
      // Planned but not recorded.
      if (dayPast) return { dateISO: dISO, state: "failed", intensity: 0, periodClosed: true };
      return { dateISO: dISO, state: "no-data", intensity: 0, periodClosed: closed };
    }

    // Multi-occurrence, period already closed → paint the period's outcome onto its days.
    if (closed) {
      const full = computePeriodStatus(habit, records, d, now);
      if (hasRecordDay) {
        return {
          dateISO: dISO,
          state: full.fulfilled ? "met" : "failed",
          intensity: full.fulfilled ? 1 : 0,
          periodClosed: true,
        };
      }
      // Planned-but-missed day only reads as failed when the whole period failed.
      if (!full.fulfilled && dayPast) {
        return { dateISO: dISO, state: "failed", intensity: 0, periodClosed: true };
      }
      return { dateISO: dISO, state: "no-data", intensity: 0, periodClosed: true };
    }

    // Multi-occurrence, period in progress → colour by cumulative intensity, no state border.
    if (hasRecordDay) {
      const met = dayMeetingCount > 0;
      return {
        dateISO: dISO,
        state: met ? "met" : "failed",
        intensity: met ? statusUpToD.progressRatio : 0,
        periodClosed: false,
      };
    }
    if (dayPast) return { dateISO: dISO, state: "failed", intensity: 0, periodClosed: false };
    return { dateISO: dISO, state: "no-data", intensity: 0, periodClosed: false };
  });
}

/** A closed natural period, used as an X-axis point for the completion line chart. */
export interface ClosedPeriodRef {
  key: string;
  startISO: string;
  endISO: string;
  /** A representative date inside the period (for `computePeriodStatus`). */
  referenceISO: string;
}

/**
 * The last `count` ALREADY-CLOSED natural periods for `period`, most recent last (ascending),
 * walking backwards from the period immediately before the in-progress one. Consistent with the
 * streak/affinity rule that the in-progress period is never counted (requirement 8bis.3).
 */
export function recentClosedPeriods(
  period: RecurrencePeriod,
  count: number,
  now: Date = new Date(),
): ClosedPeriodRef[] {
  const refs: ClosedPeriodRef[] = [];
  const current = getPeriodBounds(period, now);
  // Day before the current period start always lands in the previous natural period.
  let refISO = toISODate(subDays(fromISODate(current.startISO), 1));
  for (let i = 0; i < count; i++) {
    const b = getPeriodBounds(period, fromISODate(refISO));
    refs.push({ key: b.key, startISO: b.startISO, endISO: b.endISO, referenceISO: refISO });
    refISO = toISODate(subDays(fromISODate(b.startISO), 1));
  }
  return refs.reverse();
}
