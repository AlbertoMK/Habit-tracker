/**
 * Streak calculation (requirement 8bis.3).
 *
 * A habit's streak is the number of consecutive, ALREADY-CLOSED natural periods (per the
 * habit's own recurrence period) in which it was fulfilled, counted backwards from the most
 * recent closed period. The in-progress period never counts and never breaks the streak.
 */
import { subDays } from "date-fns";
import { getHabitById } from "../db/repositories/habits";
import { listRecords } from "../db/repositories/records";
import type { Habit, RecurrencePeriod } from "../db/types";
import { computePeriodStatus } from "./compliance";
import { fromISODate, getPeriodBounds, toISODate } from "./periods";

/** Safety cap so a misconfiguration can never spin forever (≈10 years of daily periods). */
export const MAX_STREAK_LOOKBACK_PERIODS = 3660;

/**
 * Pure streak count: given period fulfillment flags ordered MOST-RECENT-CLOSED first, returns
 * the number of leading consecutive `true` values. A single `false` stops the streak.
 */
export function computeStreak(fulfillmentsMostRecentFirst: readonly boolean[]): number {
  let streak = 0;
  for (const fulfilled of fulfillmentsMostRecentFirst) {
    if (!fulfilled) break;
    streak += 1;
  }
  return streak;
}

/**
 * Computes a habit's current streak by walking closed natural periods backwards from the
 * period immediately before the in-progress one, evaluating each via the compliance module.
 * Stops at the first unfulfilled period, or once periods predate the habit's creation.
 */
export async function getHabitStreak(habitId: string, now: Date = new Date()): Promise<number> {
  const habit = await getHabitById(habitId);
  if (!habit) return 0;
  return computeHabitStreakWithLoader(habit, now, (fromISO, toISO) =>
    listRecords({ habitId, from: fromISO, to: toISO }),
  );
}

/**
 * Core streak walk, decoupled from the DB via a records loader so it stays testable. The
 * most recent CLOSED period is the one containing the day just before the current period start.
 */
export async function computeHabitStreakWithLoader(
  habit: Habit,
  now: Date,
  loadRecords: (fromISO: string, toISO: string) => Promise<Array<{ id: string; date: string; value: number; createdAt: string }>>,
): Promise<number> {
  const period: RecurrencePeriod = habit.recurrencePeriod;
  const habitStartISO = habit.createdAt.slice(0, 10); // "YYYY-MM-DD" prefix

  // 1. Evaluate current (in-progress) period: if fulfilled, it adds +1 to the streak
  const currentBounds = getPeriodBounds(period, now);
  const currentRecords = await loadRecords(currentBounds.startISO, currentBounds.endISO);
  const currentStatus = computePeriodStatus(habit, currentRecords, now, now);

  let streak = 0;
  if (currentStatus.fulfilled) {
    streak += 1;
  }

  // 2. Walk backwards through previous closed periods
  let referenceISO = shiftToPreviousPeriodDate(currentBounds.startISO);

  for (let i = 0; i < MAX_STREAK_LOOKBACK_PERIODS; i++) {
    const bounds = getPeriodBounds(period, fromISODate(referenceISO));
    // Stop once the period ends before the habit existed
    if (bounds.endISO < habitStartISO) break;

    const records = await loadRecords(bounds.startISO, bounds.endISO);
    const status = computePeriodStatus(habit, records, fromISODate(referenceISO), now);
    if (!status.fulfilled) break;

    streak += 1;
    referenceISO = shiftToPreviousPeriodDate(bounds.startISO);
  }

  return streak;
}

/** The day immediately before a period's start always lands in the previous natural period. */
function shiftToPreviousPeriodDate(periodStartISO: string): string {
  return toISODate(subDays(fromISODate(periodStartISO), 1));
}
