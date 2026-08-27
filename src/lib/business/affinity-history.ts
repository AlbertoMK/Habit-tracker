/**
 * Affinity history capture (requirement 6).
 *
 * Goal affinity is computed on the fly for the present moment over a rolling 14-day window
 * (see {@link getGlobalAffinity} / {@link getHabitAffinity} in ./affinity). That yields the
 * CURRENT value but keeps no history, so there is no way to chart how affinity has evolved.
 * {@link captureAffinitySnapshot} takes a point-in-time reading of the (already-implemented,
 * unchanged) affinity calculation and PERSISTS it, one row per day, so a historical series can
 * grow going forward.
 *
 * This module adds ONLY the persistence/capture layer — it does not alter any affinity math.
 */
import { listActiveHabits } from "../db/repositories/habits";
import { upsertSnapshot } from "../db/repositories/affinity-snapshots";
import { getGlobalAffinity, getHabitAffinity } from "./affinity";
import { toISODate } from "./periods";

/**
 * Captures a daily affinity snapshot for `date` (defaults to now): the account-level GLOBAL
 * affinity plus each ACTIVE habit's individual affinity, reusing the existing affinity
 * calculation. Values that are `null` (nothing evaluable in the window yet) are skipped — the
 * snapshot column is NOT NULL and a "no data" state is better represented by an absent row.
 *
 * Idempotent: because it persists via {@link upsertSnapshot}, calling it more than once on the
 * same day does NOT create duplicate rows — it just refreshes each day's value to the latest.
 * That makes it safe to trigger from a daily cron (or to re-run manually).
 *
 * @param date reference date used both as the snapshot's date key and as "now" for the
 *   rolling-window affinity computation. Defaults to the current date/time.
 */
export async function captureAffinitySnapshot(date: Date = new Date()): Promise<void> {
  const dateISO = toISODate(date);

  // Global (account-level) snapshot.
  const global = await getGlobalAffinity(date);
  if (global !== null) {
    await upsertSnapshot(dateISO, null, global);
  }

  // Per-active-habit snapshots (archived habits are excluded, consistent with global affinity).
  const habits = await listActiveHabits();
  for (const habit of habits) {
    const affinity = await getHabitAffinity(habit.id, date);
    if (affinity !== null) {
      await upsertSnapshot(dateISO, habit.id, affinity);
    }
  }
}
