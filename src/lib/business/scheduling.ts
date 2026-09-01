/**
 * Scheduling algorithms (requirements 3.1 and 3.2).
 *
 * Both the initial auto-assignment and the post-failure reassignment are implemented as PURE
 * functions over plain date lists so they can be unit-tested exhaustively (including the
 * anti-loop rule). DB-backed wrappers gather the inputs (candidate days, category-occupied
 * days) and delegate to the pure functions.
 */
import { getISODay } from "date-fns";
import { getHabitById, listActiveHabits } from "../db/repositories/habits";
import { listTasks } from "../db/repositories/tasks";
import type { Habit, RecurrencePeriod } from "../db/types";
import {
  daysInPeriod,
  fromISODate,
  getPeriodBounds,
  toISODate,
} from "./periods";

// ------------------------------------------------------------------
// Even distribution
// ------------------------------------------------------------------

/**
 * Picks `count` items from `sorted` spread as evenly as possible using index = floor(i*n/count).
 *
 * This yields the intuitive "spread" the requirements expect, e.g. 3 of 7 weekdays
 * (Mon..Sun) → indices 0,2,4 = Mon/Wed/Fri (requirement 3.1 example), rather than a
 * clustered Mon/Tue/Wed. If `count` >= available items, all items are returned.
 */
export function pickEvenlyDistributed<T>(sorted: readonly T[], count: number): T[] {
  const n = sorted.length;
  if (count <= 0 || n === 0) return [];
  if (count >= n) return [...sorted];
  const picked: T[] = [];
  for (let i = 0; i < count; i++) {
    picked.push(sorted[Math.floor((i * n) / count)]);
  }
  return picked;
}

/**
 * Pure helper to determine whether an active habit is scheduled for a given date.
 */
export function isHabitScheduledForDate(habit: Habit, dateInput: Date | string): boolean {
  if (habit.status !== "active") return false;
  const dateObj = typeof dateInput === "string" ? fromISODate(dateInput) : dateInput;
  const dateISO = typeof dateInput === "string" ? dateInput : toISODate(dateInput);

  if (habit.endDate && dateISO > habit.endDate) {
    return false;
  }

  // Daily recurrence
  if (habit.recurrencePeriod === "day") {
    if (habit.manualWeekdays && habit.manualWeekdays.length > 0) {
      const weekday = getISODay(dateObj);
      return habit.manualWeekdays.includes(weekday);
    }
    return true;
  }

  // Weekly or Monthly recurrence with manualWeekdays
  if (habit.manualWeekdays && habit.manualWeekdays.length > 0) {
    const weekday = getISODay(dateObj);
    return habit.manualWeekdays.includes(weekday);
  }

  // Weekly or Monthly recurrence with even distribution
  const bounds = getPeriodBounds(habit.recurrencePeriod, dateObj);
  const days = daysInPeriod(bounds);
  const scheduledDays = pickEvenlyDistributed(days, habit.recurrenceTimes);
  return scheduledDays.includes(dateISO);
}

// ------------------------------------------------------------------
// 3.1 Initial auto-assignment
// ------------------------------------------------------------------

export type AutoAssignResult =
  | {
      /** A uniform, category-collision-free distribution was found (or no category to avoid). */
      status: "assigned";
      dates: string[];
    }
  | {
      /**
       * ANTI-LOOP RULE (requirement 3.1): no collision-free uniform distribution exists for the
       * whole period. We do NOT retry day-by-day or recurse. Instead we compute the best uniform
       * distribution ignoring category collisions and hand it back ONCE for the user to confirm.
       * The caller asks a single yes/no; on "no" it creates nothing and prompts manual assignment.
       */
      status: "requires_confirmation";
      reason: "category_overlap_unavoidable";
      proposedDates: string[];
    };

export interface AutoAssignParams {
  targetTimes: number;
  /** Sorted ISO dates that are valid candidates within the period (already filtered). */
  candidateDates: string[];
  /** ISO dates already occupied by another habit of the SAME category. */
  sameCategoryTaskDates: string[];
}

/**
 * Computes the initial auto-assignment for one habit/period.
 *
 * Decision (anti-loop): if there are at least `effectiveTarget` candidate days with NO
 * same-category collision, a collision-free distribution provably exists and is applied
 * directly. Otherwise we cannot avoid overlap this period, so we return `requires_confirmation`
 * with the best uniform distribution over all candidate days — computed once, no looping.
 */
export function computeAutoAssignment(params: AutoAssignParams): AutoAssignResult {
  const { targetTimes, candidateDates, sameCategoryTaskDates } = params;
  const sortedCandidates = [...candidateDates].sort();
  // We can never place more than one task per day, so the effective target is capped by supply.
  const effectiveTarget = Math.min(targetTimes, sortedCandidates.length);

  if (effectiveTarget <= 0) {
    return { status: "assigned", dates: [] };
  }

  const collisionSet = new Set(sameCategoryTaskDates);
  const freeDates = sortedCandidates.filter((d) => !collisionSet.has(d));

  if (freeDates.length >= effectiveTarget) {
    // A collision-free uniform distribution exists → apply directly, no question asked.
    return { status: "assigned", dates: pickEvenlyDistributed(freeDates, effectiveTarget) };
  }

  // No collision-free distribution possible for the whole period → ask once.
  return {
    status: "requires_confirmation",
    reason: "category_overlap_unavoidable",
    proposedDates: pickEvenlyDistributed(sortedCandidates, effectiveTarget),
  };
}

// ------------------------------------------------------------------
// 3.2 Reassignment after "No voy a completar esta tarea"
// ------------------------------------------------------------------

export type ReassignResult =
  | { status: "not_applicable"; reason: "daily_recurrence" }
  | { status: "reassign"; date: string; skipsCategoryConstraint: false }
  | {
      /** No day satisfies both constraints; ask the user to skip the category rule (req 3.2.3). */
      status: "requires_category_override";
      candidateDate: string;
    }
  | { status: "no_slot" };

export interface ReassignParams {
  recurrencePeriod: RecurrencePeriod;
  /**
   * Sorted ISO dates in the current period that have NO task of this habit and are still
   * available (typically today..periodEnd). The failed task's own date must be excluded.
   */
  candidateDates: string[];
  /** ISO dates already occupied by another habit of the SAME category. */
  sameCategoryTaskDates: string[];
}

/**
 * Selects the day to move a failed task to (requirement 3.2). Never automatic — the caller
 * always confirms with the user. Daily-recurrence habits are out of scope (every day already
 * has its own occurrence), so this returns `not_applicable`.
 */
export function computeReassignment(params: ReassignParams): ReassignResult {
  if (params.recurrencePeriod === "day") {
    return { status: "not_applicable", reason: "daily_recurrence" };
  }
  const sorted = [...params.candidateDates].sort();
  if (sorted.length === 0) {
    return { status: "no_slot" };
  }
  const collisionSet = new Set(params.sameCategoryTaskDates);
  // 1+2: first day with no same-category collision.
  const collisionFree = sorted.find((d) => !collisionSet.has(d));
  if (collisionFree) {
    return { status: "reassign", date: collisionFree, skipsCategoryConstraint: false };
  }
  // 3: a day exists but only if we skip the category constraint → ask the user.
  return { status: "requires_category_override", candidateDate: sorted[0] };
}

// ------------------------------------------------------------------
// DB-backed wrappers
// ------------------------------------------------------------------

/** Effective end of planning for a habit's period: min(periodEnd, endDate) if endDate set. */
function effectivePeriodDays(habit: Habit, periodStartISO: string, periodEndISO: string, fromISO: string): string[] {
  const period = habit.recurrencePeriod;
  const bounds = getPeriodBounds(period, fromISODate(periodStartISO));
  let days = daysInPeriod(bounds);
  // Only days within [fromISO, periodEnd] (and <= endDate if set).
  days = days.filter((d) => d >= fromISO && d <= periodEndISO);
  if (habit.endDate) {
    days = days.filter((d) => d <= habit.endDate!);
  }
  return days;
}

/** ISO dates within [fromISO, toISO] occupied by tasks of OTHER active habits in `categoryId`. */
async function sameCategoryOccupiedDates(
  categoryId: string | null,
  excludeHabitId: string,
  fromISO: string,
  toISO: string,
): Promise<string[]> {
  if (!categoryId) return [];
  const siblings = (await listActiveHabits()).filter(
    (h) => h.categoryId === categoryId && h.id !== excludeHabitId,
  );
  const dates = new Set<string>();
  for (const sibling of siblings) {
    const tasks = await listTasks({ habitId: sibling.id, from: fromISO, to: toISO });
    for (const t of tasks) dates.add(t.date);
  }
  return [...dates];
}

/**
 * Computes the initial auto-assignment for an active habit for the natural period containing
 * `date`, honoring category-collision avoidance and the anti-loop rule. Read-only: it returns
 * the proposal; task creation happens in {@link materializeAssignment} after any confirmation.
 */
export async function planHabitAutoAssignment(
  habitId: string,
  date: Date = new Date(),
): Promise<AutoAssignResult | null> {
  const habit = await getHabitById(habitId);
  if (!habit || habit.status !== "active") return null;
  const period = habit.recurrencePeriod;
  const targetTimes = habit.recurrenceTimes;
  const bounds = getPeriodBounds(period, date);

  // Candidate days: from today (or period start if in the future) through the period end.
  const fromISO = toISODate(date) > bounds.startISO ? toISODate(date) : bounds.startISO;
  const candidateDates = effectivePeriodDays(habit, bounds.startISO, bounds.endISO, fromISO);
  const sameCategoryTaskDates = await sameCategoryOccupiedDates(
    habit.categoryId,
    habit.id,
    bounds.startISO,
    bounds.endISO,
  );

  return computeAutoAssignment({ targetTimes, candidateDates, sameCategoryTaskDates });
}

/** Creates `auto` tasks for the given dates (skips dates that already have a task of the habit). */
export async function materializeAssignment(
  habitId: string,
  dates: string[],
  source: "auto" | "manual" = "auto",
): Promise<void> {
  const { createTask } = await import("../db/repositories/tasks");
  const existing = await listTasks({ habitId });
  const taken = new Set(existing.map((t) => t.date));
  for (const date of dates) {
    if (!taken.has(date)) {
      await createTask({ habitId, date, source });
    }
  }
}

/**
 * Computes a reassignment proposal for a failed task (requirement 3.2). Loads the habit and
 * current period, then delegates to {@link computeReassignment}.
 */
export async function planReassignmentForTask(
  habitId: string,
  failedTaskDate: string,
  now: Date = new Date(),
): Promise<ReassignResult | null> {
  const habit = await getHabitById(habitId);
  if (!habit) return null;
  const period = habit.recurrencePeriod;
  if (period === "day") {
    return { status: "not_applicable", reason: "daily_recurrence" };
  }
  const bounds = getPeriodBounds(period, fromISODate(failedTaskDate));
  const todayISO = toISODate(now);
  // Remaining days in the period (today onward), excluding days that already hold a task of
  // this habit (including the failed task's own date).
  const fromISO = todayISO > bounds.startISO ? todayISO : bounds.startISO;
  let candidateDates = effectivePeriodDays(habit, bounds.startISO, bounds.endISO, fromISO);
  const habitTasks = await listTasks({ habitId, from: bounds.startISO, to: bounds.endISO });
  const occupiedByHabit = new Set(habitTasks.map((t) => t.date));
  occupiedByHabit.add(failedTaskDate);
  candidateDates = candidateDates.filter((d) => !occupiedByHabit.has(d));

  const sameCategoryTaskDates = await sameCategoryOccupiedDates(
    habit.categoryId,
    habit.id,
    bounds.startISO,
    bounds.endISO,
  );

  return computeReassignment({
    recurrencePeriod: period,
    candidateDates,
    sameCategoryTaskDates,
  });
}
