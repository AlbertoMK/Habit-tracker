/**
 * Goal affinity calculation (requirement 6).
 *
 * Affinity is a 0..100% consistency score over the last {@link AFFINITY_WINDOW_DAYS} natural
 * days. It is computed both per-habit and globally (account level).
 *
 *  - day/week habits: each already-resolved period in the window contributes its fulfillment
 *    (fulfilled = 1, failed = 0). Only periods the habit was actually planned/logged in count.
 *  - month habits: the month doesn't close until it ends, so the in-progress month uses PARTIAL
 *    progress — the fraction of the monthly objective reached relative to the fraction of the
 *    month elapsed (being ahead of pace can score up to 1). If the window straddles a month
 *    boundary, the already-closed previous month is combined in as an additional unit.
 *  - Global affinity = average of the per-habit affinities of all ACTIVE habits.
 *
 * All weighting is uniform across the window (no recency weighting), per requirement 6.
 * Pure functions carry the math (unit-testable); DB wrappers assemble the inputs.
 */
import { subDays } from "date-fns";
import { listActiveHabits, getHabitById } from "../db/repositories/habits";
import { listRecords } from "../db/repositories/records";
import { listTasks } from "../db/repositories/tasks";
import type { Habit, RecurrencePeriod } from "../db/types";
import { computePeriodStatus } from "./compliance";
import {
  fromISODate,
  getPeriodBounds,
  isPeriodClosed,
  monthElapsedFraction,
  toISODate,
} from "./periods";

/** Rolling window length for affinity, in natural days (requirement 6). */
export const AFFINITY_WINDOW_DAYS = 14;

/**
 * Partial-progress score for an in-progress month (requirement 6). It rewards being on/ahead
 * of pace: achieved fraction of the objective divided by the fraction of the month elapsed,
 * capped at 1. Example: 50% of the month elapsed with 60% of the objective done → 0.6/0.5 = 1.
 */
export function computeMonthPartialScore(achievedFraction: number, elapsedFraction: number): number {
  if (elapsedFraction <= 0) {
    // Guard against division by zero at the very start of a month: fall back to raw progress.
    return clamp01(achievedFraction);
  }
  return clamp01(achievedFraction / elapsedFraction);
}

/** Average of the given unit scores, or null when there is nothing evaluable in the window. */
export function computeHabitAffinity(units: readonly number[]): number | null {
  if (units.length === 0) return null;
  const sum = units.reduce((acc, v) => acc + v, 0);
  return sum / units.length;
}

/** Global affinity: average over per-habit affinities, ignoring habits with no evaluable data. */
export function computeGlobalAffinity(habitAffinities: ReadonlyArray<number | null>): number | null {
  const values = habitAffinities.filter((v): v is number => v !== null);
  if (values.length === 0) return null;
  return values.reduce((acc, v) => acc + v, 0) / values.length;
}

function clamp01(n: number): number {
  if (Number.isNaN(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

// ------------------------------------------------------------------
// DB-backed wrappers
// ------------------------------------------------------------------

/** Distinct period keys (with a representative reference date) touching the window, per period. */
function enumeratePeriodsInWindow(
  period: RecurrencePeriod,
  windowStartISO: string,
  windowEndISO: string,
): Array<{ key: string; referenceISO: string }> {
  const seen = new Map<string, string>();
  let cursor = fromISODate(windowStartISO);
  const end = fromISODate(windowEndISO);
  // Step day-by-day; getPeriodBounds collapses days into their day/week/month key.
  while (cursor.getTime() <= end.getTime()) {
    const bounds = getPeriodBounds(period, cursor);
    if (!seen.has(bounds.key)) seen.set(bounds.key, toISODate(cursor));
    cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 1);
  }
  return [...seen.entries()].map(([key, referenceISO]) => ({ key, referenceISO }));
}

/**
 * Builds the affinity unit-scores for one habit over the window and averages them.
 * Returns null when the habit had nothing evaluable in the window.
 */
export async function getHabitAffinity(habitId: string, now: Date = new Date()): Promise<number | null> {
  const habit = await getHabitById(habitId);
  if (!habit) return null;
  return buildHabitAffinity(habit, now);
}

async function buildHabitAffinity(habit: Habit, now: Date): Promise<number | null> {
  const period = habit.recurrencePeriod;
  const windowEndISO = toISODate(now);
  const windowStartISO = toISODate(subDays(now, AFFINITY_WINDOW_DAYS - 1));

  const units: number[] = [];

  for (const { referenceISO } of enumeratePeriodsInWindow(period, windowStartISO, windowEndISO)) {
    const bounds = getPeriodBounds(period, fromISODate(referenceISO));
    const records = await listRecords({ habitId: habit.id, from: bounds.startISO, to: bounds.endISO });

    if (period === "month") {
      const status = computePeriodStatus(habit, records, fromISODate(referenceISO), now);
      if (bounds.endISO < windowStartISO) continue; // fully before window
      if (status.isClosed) {
        // Closed prior month → binary fulfilled unit.
        units.push(status.fulfilled ? 1 : 0);
      } else {
        // In-progress month → partial progress vs. elapsed time.
        const elapsed = monthElapsedFraction(now);
        units.push(computeMonthPartialScore(status.progressRatio, elapsed));
      }
      continue;
    }

    // day / week: only ALREADY-CLOSED periods count, and only if the habit was planned/logged.
    if (!isPeriodClosed(bounds, now)) continue;
    const tasks = await listTasks({ habitId: habit.id, from: bounds.startISO, to: bounds.endISO });
    const wasExpected = tasks.length > 0 || records.length > 0;
    if (!wasExpected) continue;
    const status = computePeriodStatus(habit, records, fromISODate(referenceISO), now);
    units.push(status.fulfilled ? 1 : 0);
  }

  return computeHabitAffinity(units);
}

/**
 * Global (account-level) affinity: average of every ACTIVE habit's affinity over the window
 * (requirement 6). Archived habits are excluded (requirement 1.5).
 */
export async function getGlobalAffinity(now: Date = new Date()): Promise<number | null> {
  const habits = await listActiveHabits();
  const affinities: Array<number | null> = [];
  for (const habit of habits) {
    affinities.push(await buildHabitAffinity(habit, now));
  }
  return computeGlobalAffinity(affinities);
}
