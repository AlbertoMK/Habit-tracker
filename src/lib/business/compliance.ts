/**
 * Centralized compliance module (requirement 1.4).
 *
 * This is the SINGLE SOURCE OF TRUTH for whether a habit's period objective is met. Every
 * view/API must consult {@link getHabitPeriodStatus} / {@link getAllActiveHabitsStatusForDate}
 * instead of computing fulfillment on its own, guaranteeing total consistency across screens.
 *
 * The pure function {@link computePeriodStatus} contains all the business logic and takes plain
 * data (habit config + records) so it is fully unit-testable without a database. The DB-backed
 * wrappers below just fetch the inputs and delegate to it.
 *
 * Threshold semantics (requirement 1.3):
 *  - boolean      → each completed record (value = 1) is one fulfilled occurrence; the period is
 *                   met once there are ≥ X completed records.
 *  - numeric ACUMULADO  → the threshold is evaluated on the SUM of all records in the period.
 *  - numeric INDIVIDUAL → each record is evaluated on its own; the period is met once ≥ X records
 *                   individually meet the threshold. Meeting records BEYOND the X required are
 *                   "excess": still visible, but flagged countedInPeriod=false and ignored for
 *                   fulfillment.
 *  - Free/unplanned records count exactly like planned-task records.
 */
import { getHabitById, listActiveHabits } from "../db/repositories/habits";
import { listRecords, setRecordFlags } from "../db/repositories/records";
import { getDb } from "../db/client";
import { nanoid } from "nanoid";
import type { Habit, HabitRecord, RecurrencePeriod, ThresholdComparator } from "../db/types";
import { getPeriodBounds, isDateInPeriod, isPeriodClosed, type PeriodBounds } from "./periods";

/** Boolean habits store completion as value = 1. */
export const BOOLEAN_COMPLETED_VALUE = 1;

/** Which fulfillment algorithm applies to a habit's period. */
export type ComplianceMode = "boolean" | "accumulated" | "individual";

/** Minimal habit shape the compute function needs. */
export type ComplianceHabit = Pick<
  Habit,
  | "id"
  | "valueType"
  | "numericThreshold"
  | "thresholdComparator"
  | "thresholdMode"
  | "recurrencePeriod"
  | "recurrenceTimes"
>;

/** Minimal record shape the compute function needs. */
export type ComplianceRecord = Pick<HabitRecord, "id" | "date" | "value" | "createdAt">;

export interface RecordFlag {
  recordId: string;
  meetsThreshold: boolean;
  countedInPeriod: boolean;
}

export interface HabitPeriodStatus {
  habitId: string;
  mode: ComplianceMode;
  period: RecurrencePeriod;
  periodKey: string;
  periodStartISO: string;
  periodEndISO: string;
  /** Required occurrences/repetitions (X). */
  targetTimes: number;
  fulfilled: boolean;
  /** 0..1 progress toward the objective (used by affinity/stats). */
  progressRatio: number;
  /** Count of qualifying occurrences (boolean completions or individual meeting records). */
  meetingCount: number;
  /** Sum of record values in the period (relevant for accumulated numeric). */
  accumulatedValue: number;
  /** Whether the natural period has fully ended relative to the reference "now". */
  isClosed: boolean;
  /** Per-record flags this module is the source of truth for. */
  recordFlags: RecordFlag[];
}

function resolveMode(habit: ComplianceHabit): ComplianceMode {
  if (habit.valueType === "boolean") return "boolean";
  // Numeric: accumulated only when explicitly configured; otherwise evaluate per record.
  return habit.thresholdMode === "accumulated" ? "accumulated" : "individual";
}

/** Does a single numeric value satisfy the habit's threshold+comparator? */
function valueMeetsThreshold(
  value: number,
  threshold: number,
  comparator: ThresholdComparator,
): boolean {
  return comparator === "min" ? value >= threshold : value <= threshold;
}

function clamp01(n: number): number {
  if (Number.isNaN(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

/**
 * Pure fulfillment computation for one habit over the natural period that contains
 * `referenceDate`. Records may be the full history for the habit; they are filtered to the
 * period internally and sorted by (date, createdAt) so "first X" excess logic is deterministic.
 */
export function computePeriodStatus(
  habit: ComplianceHabit,
  records: ComplianceRecord[],
  referenceDate: Date,
  now: Date = new Date(),
): HabitPeriodStatus {
  // Recurrence is mandatory (requirement 1.2), so period and target are always present.
  const period = habit.recurrencePeriod;
  const targetTimes = habit.recurrenceTimes;
  const bounds: PeriodBounds = getPeriodBounds(period, referenceDate);
  const mode = resolveMode(habit);

  const periodRecords = records
    .filter((r) => isDateInPeriod(r.date, bounds))
    .sort((a, b) => (a.date === b.date ? a.createdAt.localeCompare(b.createdAt) : a.date.localeCompare(b.date)));

  const recordFlags: RecordFlag[] = [];
  let meetingCount = 0;
  let accumulatedValue = 0;
  let fulfilled = false;
  let progressRatio = 0;

  if (mode === "boolean") {
    for (const r of periodRecords) {
      const completed = r.value >= BOOLEAN_COMPLETED_VALUE;
      accumulatedValue += r.value;
      if (completed) meetingCount += 1;
      // Boolean has no "excess" concept in the requirements; every record counts in-period.
      recordFlags.push({ recordId: r.id, meetsThreshold: completed, countedInPeriod: true });
    }
    fulfilled = meetingCount >= targetTimes;
    progressRatio = targetTimes > 0 ? clamp01(meetingCount / targetTimes) : meetingCount > 0 ? 1 : 0;
  } else {
    // Numeric modes require threshold + comparator (guaranteed by habit validation).
    const threshold = habit.numericThreshold ?? 0;
    const comparator: ThresholdComparator = habit.thresholdComparator ?? "min";

    if (mode === "accumulated") {
      for (const r of periodRecords) {
        accumulatedValue += r.value;
        const meets = valueMeetsThreshold(r.value, threshold, comparator);
        // In accumulated mode all records contribute to the sum, so all count in-period.
        recordFlags.push({ recordId: r.id, meetsThreshold: meets, countedInPeriod: true });
      }
      fulfilled = valueMeetsThreshold(accumulatedValue, threshold, comparator);
      meetingCount = fulfilled ? targetTimes : 0;
      progressRatio = accumulatedProgress(accumulatedValue, threshold, comparator, fulfilled);
    } else {
      // INDIVIDUAL: count records meeting the threshold; the first X counted, the rest excess.
      for (const r of periodRecords) {
        accumulatedValue += r.value;
        const meets = valueMeetsThreshold(r.value, threshold, comparator);
        let countedInPeriod = true;
        if (meets) {
          if (meetingCount < targetTimes) {
            meetingCount += 1; // still needed → counts
          } else {
            countedInPeriod = false; // excess meeting record → visible but ignored (req 1.3)
          }
        }
        recordFlags.push({ recordId: r.id, meetsThreshold: meets, countedInPeriod });
      }
      fulfilled = meetingCount >= targetTimes;
      progressRatio = targetTimes > 0 ? clamp01(meetingCount / targetTimes) : meetingCount > 0 ? 1 : 0;
    }
  }

  return {
    habitId: habit.id,
    mode,
    period,
    periodKey: bounds.key,
    periodStartISO: bounds.startISO,
    periodEndISO: bounds.endISO,
    targetTimes,
    fulfilled,
    progressRatio,
    meetingCount,
    accumulatedValue,
    isClosed: isPeriodClosed(bounds, now),
    recordFlags,
  };
}

/**
 * Progress ratio for accumulated numeric habits.
 *  - min ("at least"): how close the sum is to reaching the threshold.
 *  - max ("at most"):  1 while under/at the threshold; degrades as the sum overshoots it.
 */
function accumulatedProgress(
  sum: number,
  threshold: number,
  comparator: ThresholdComparator,
  fulfilled: boolean,
): number {
  if (fulfilled) return 1;
  if (comparator === "min") {
    return threshold > 0 ? clamp01(sum / threshold) : 0;
  }
  // max, not fulfilled → overshot: closer to threshold from above scores higher.
  return sum > 0 ? clamp01(threshold / sum) : 1;
}

// ------------------------------------------------------------------
// DB-backed wrappers (the API views should call these)
// ------------------------------------------------------------------

/**
 * Computes the fulfillment status of `habitId` for the natural period containing `date`.
 * Read-only: it does not mutate the database. Use {@link syncRecordFlags} /
 * {@link persistPeriodResult} after a record change to materialize the derived state.
 */
export async function getHabitPeriodStatus(
  habitId: string,
  date: Date = new Date(),
  now: Date = new Date(),
): Promise<HabitPeriodStatus | null> {
  const habit = await getHabitById(habitId);
  if (!habit) return null;
  const period = habit.recurrencePeriod;
  const bounds = getPeriodBounds(period, date);
  const records = await listRecords({ habitId, from: bounds.startISO, to: bounds.endISO });
  return computePeriodStatus(habit, records, date, now);
}

/**
 * Status of every ACTIVE habit for the natural period containing `date` (requirement 1.4).
 * Archived habits are excluded from this forward-looking view (requirement 1.5).
 */
export async function getAllActiveHabitsStatusForDate(
  date: Date = new Date(),
  now: Date = new Date(),
): Promise<HabitPeriodStatus[]> {
  const habits = await listActiveHabits();
  const statuses: HabitPeriodStatus[] = [];
  for (const habit of habits) {
    const period = habit.recurrencePeriod;
    const bounds = getPeriodBounds(period, date);
    const records = await listRecords({ habitId: habit.id, from: bounds.startISO, to: bounds.endISO });
    statuses.push(computePeriodStatus(habit, records, date, now));
  }
  return statuses;
}

/** Persists this module's per-record flags (meetsThreshold / countedInPeriod) to the DB. */
export async function syncRecordFlags(status: HabitPeriodStatus): Promise<void> {
  for (const flag of status.recordFlags) {
    await setRecordFlags(flag.recordId, {
      meetsThreshold: flag.meetsThreshold,
      countedInPeriod: flag.countedInPeriod,
    });
  }
}

/**
 * Upserts the materialized period_results cache row for a computed status. Used by streaks/
 * affinity/stats so they don't recompute from scratch. Keyed by (habit_id, period_key).
 */
export async function persistPeriodResult(status: HabitPeriodStatus): Promise<void> {
  const db = getDb();
  const existing = await db.execute({
    sql: `SELECT id FROM period_results WHERE habit_id = ? AND period_key = ?`,
    args: [status.habitId, status.periodKey],
  });
  const now = new Date().toISOString();
  if (existing.rows[0]) {
    await db.execute({
      sql: `UPDATE period_results
            SET period_start = ?, period_end = ?, fulfilled = ?, progress_ratio = ?, is_closed = ?, computed_at = ?
            WHERE habit_id = ? AND period_key = ?`,
      args: [
        status.periodStartISO,
        status.periodEndISO,
        status.fulfilled ? 1 : 0,
        status.progressRatio,
        status.isClosed ? 1 : 0,
        now,
        status.habitId,
        status.periodKey,
      ],
    });
  } else {
    await db.execute({
      sql: `INSERT INTO period_results
            (id, habit_id, period_key, period_start, period_end, fulfilled, progress_ratio, is_closed, computed_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        nanoid(),
        status.habitId,
        status.periodKey,
        status.periodStartISO,
        status.periodEndISO,
        status.fulfilled ? 1 : 0,
        status.progressRatio,
        status.isClosed ? 1 : 0,
        now,
      ],
    });
  }
}
