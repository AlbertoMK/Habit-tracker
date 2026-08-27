/**
 * Report data assembly for the email reports (requirement 4.3).
 *
 * A report compares habit performance across a set of time buckets that depend on the report
 * type:
 *   - daily   → the last {@link DAILY_COMPARISON_DAYS} calendar days.
 *   - weekly  → the previous natural week vs. the current natural week.
 *   - monthly → the previous natural month vs. the current natural month.
 *
 * For every bucket we compute a **completion rate** = completed planned tasks ÷ total planned
 * tasks in the bucket, per habit, aggregated globally, and grouped by category. We also surface
 * the affinity (requirement 6) per habit and globally.
 *
 * The bucket math ({@link computeReportBuckets}) and the completion math
 * ({@link computeCompletionRate}, {@link aggregateCompletions}) are PURE and unit-tested. The
 * DB-backed {@link buildReportData} just gathers rows and delegates to them, so no SMTP or live
 * database is needed to exercise the report logic.
 */
import { subDays, subWeeks, subMonths } from "date-fns";
import { listActiveHabits } from "../db/repositories/habits";
import { listCategories } from "../db/repositories/categories";
import { listTasks } from "../db/repositories/tasks";
import type { Category, Habit, TaskStatus } from "../db/types";
import { getPeriodBounds } from "./periods";
import { getHabitPeriodStatus } from "./compliance";
import { getGlobalAffinity, getHabitAffinity } from "./affinity";

export const REPORT_TYPES = ["daily", "weekly", "monthly"] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

/** Number of trailing days shown in the daily report comparison (requirement 4.3). */
export const DAILY_COMPARISON_DAYS = 5;

/** The task status that counts as "done" for completion rate. */
const COMPLETED_STATUS: TaskStatus = "completed";

export interface ComparisonBucket {
  /** Short axis label, e.g. "25/08", "Sem. ant.", "Mes actual". */
  label: string;
  startISO: string;
  endISO: string;
  /** True for the most recent bucket (the "current" period). */
  isCurrent: boolean;
}

export interface Completion {
  total: number;
  completed: number;
  /** completed / total, or 0 when nothing was planned. */
  rate: number;
}

export interface HabitReportRow {
  habitId: string;
  title: string;
  iconId: string;
  categoryId: string | null;
  affinity: number | null;
  /** Completion per bucket, aligned to {@link ReportData.buckets} order. */
  bucketCompletions: Completion[];
  /** Whether the habit's current natural period objective is already fulfilled. */
  currentFulfilled: boolean;
}

export interface CategoryReportRow {
  categoryId: string | null;
  name: string;
  color: string | null;
  bucketCompletions: Completion[];
}

export interface ReportData {
  type: ReportType;
  generatedAtISO: string;
  recipientEmail: string;
  buckets: ComparisonBucket[];
  globalAffinity: number | null;
  /** Aggregate completion across ALL active habits, per bucket. */
  globalCompletions: Completion[];
  habits: HabitReportRow[];
  categories: CategoryReportRow[];
}

// ------------------------------------------------------------------
// Pure math
// ------------------------------------------------------------------

/** Builds a {@link Completion} from a list of tasks, counting `completed` status as done. */
export function computeCompletionRate(tasks: ReadonlyArray<{ status: TaskStatus }>): Completion {
  const total = tasks.length;
  const completed = tasks.filter((t) => t.status === COMPLETED_STATUS).length;
  const rate = total > 0 ? completed / total : 0;
  return { total, completed, rate };
}

/** Sums a list of completions element-wise into a single aggregate completion. */
export function aggregateCompletions(completions: ReadonlyArray<Completion>): Completion {
  let total = 0;
  let completed = 0;
  for (const c of completions) {
    total += c.total;
    completed += c.completed;
  }
  return { total, completed, rate: total > 0 ? completed / total : 0 };
}

/**
 * Aggregates a list of per-habit bucket-completion arrays into one bucket-completion array.
 * All input arrays are assumed aligned to the same buckets; empty input yields `bucketCount`
 * zeroed completions.
 */
export function aggregateBucketCompletions(
  rows: ReadonlyArray<ReadonlyArray<Completion>>,
  bucketCount: number,
): Completion[] {
  const result: Completion[] = [];
  for (let i = 0; i < bucketCount; i++) {
    result.push(aggregateCompletions(rows.map((row) => row[i]).filter((c): c is Completion => c != null)));
  }
  return result;
}

/**
 * Computes the ordered comparison buckets for a report type relative to `now`. Pure: relies
 * only on the calendar helpers in `periods.ts`.
 */
export function computeReportBuckets(type: ReportType, now: Date = new Date()): ComparisonBucket[] {
  switch (type) {
    case "daily": {
      const buckets: ComparisonBucket[] = [];
      // Oldest first, today last, so the axis reads left→right in chronological order.
      for (let offset = DAILY_COMPARISON_DAYS - 1; offset >= 0; offset--) {
        const day = subDays(now, offset);
        const bounds = getPeriodBounds("day", day);
        buckets.push({
          label: formatDayLabel(bounds.startISO),
          startISO: bounds.startISO,
          endISO: bounds.endISO,
          isCurrent: offset === 0,
        });
      }
      return buckets;
    }
    case "weekly": {
      const previous = getPeriodBounds("week", subWeeks(now, 1));
      const current = getPeriodBounds("week", now);
      return [
        { label: "Sem. anterior", startISO: previous.startISO, endISO: previous.endISO, isCurrent: false },
        { label: "Sem. actual", startISO: current.startISO, endISO: current.endISO, isCurrent: true },
      ];
    }
    case "monthly": {
      const previous = getPeriodBounds("month", subMonths(now, 1));
      const current = getPeriodBounds("month", now);
      return [
        { label: "Mes anterior", startISO: previous.startISO, endISO: previous.endISO, isCurrent: false },
        { label: "Mes actual", startISO: current.startISO, endISO: current.endISO, isCurrent: true },
      ];
    }
  }
}

/** "YYYY-MM-DD" → "DD/MM" for compact daily axis labels (locale-independent). */
function formatDayLabel(iso: string): string {
  const [, month, day] = iso.split("-");
  return `${day}/${month}`;
}

// ------------------------------------------------------------------
// DB-backed assembly
// ------------------------------------------------------------------

/**
 * Assembles the full {@link ReportData} for a report type. Read-only: it queries habits, tasks,
 * categories and the compliance/affinity modules, but never mutates the database.
 */
export async function buildReportData(
  type: ReportType,
  recipientEmail: string,
  now: Date = new Date(),
): Promise<ReportData> {
  const buckets = computeReportBuckets(type, now);
  const habits = await listActiveHabits();
  const categories = await listCategories();

  const habitRows: HabitReportRow[] = [];
  for (const habit of habits) {
    const bucketCompletions = await completionsForHabit(habit, buckets);
    const affinity = await getHabitAffinity(habit.id, now);
    const status = await getHabitPeriodStatus(habit.id, now, now);
    habitRows.push({
      habitId: habit.id,
      title: habit.title,
      iconId: habit.iconId,
      categoryId: habit.categoryId,
      affinity,
      bucketCompletions,
      currentFulfilled: status?.fulfilled ?? false,
    });
  }

  const globalCompletions = aggregateBucketCompletions(
    habitRows.map((r) => r.bucketCompletions),
    buckets.length,
  );
  const globalAffinity = await getGlobalAffinity(now);
  const categoryRows = buildCategoryRows(habitRows, categories, buckets.length);

  return {
    type,
    generatedAtISO: now.toISOString(),
    recipientEmail,
    buckets,
    globalAffinity,
    globalCompletions,
    habits: habitRows,
    categories: categoryRows,
  };
}

/** Completion per bucket for one habit, querying its planned tasks in each bucket range. */
async function completionsForHabit(habit: Habit, buckets: ComparisonBucket[]): Promise<Completion[]> {
  const completions: Completion[] = [];
  for (const bucket of buckets) {
    const tasks = await listTasks({ habitId: habit.id, from: bucket.startISO, to: bucket.endISO });
    completions.push(computeCompletionRate(tasks));
  }
  return completions;
}

/** Groups habit rows by category (including an "uncategorised" bucket) and aggregates them. */
function buildCategoryRows(
  habitRows: HabitReportRow[],
  categories: Category[],
  bucketCount: number,
): CategoryReportRow[] {
  const categoryById = new Map(categories.map((c) => [c.id, c]));
  const byCategory = new Map<string | null, HabitReportRow[]>();
  for (const row of habitRows) {
    const key = row.categoryId;
    const list = byCategory.get(key) ?? [];
    list.push(row);
    byCategory.set(key, list);
  }

  const rows: CategoryReportRow[] = [];
  for (const [categoryId, group] of byCategory) {
    const category = categoryId ? categoryById.get(categoryId) : undefined;
    rows.push({
      categoryId,
      name: category?.name ?? "Sin categoría",
      color: category?.color ?? null,
      bucketCompletions: aggregateBucketCompletions(
        group.map((r) => r.bucketCompletions),
        bucketCount,
      ),
    });
  }
  // Stable ordering: named categories alphabetically, "Sin categoría" last.
  rows.sort((a, b) => {
    if (a.categoryId === null) return 1;
    if (b.categoryId === null) return -1;
    return a.name.localeCompare(b.name);
  });
  return rows;
}
