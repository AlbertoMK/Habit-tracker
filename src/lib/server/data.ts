/**
 * Server-side read layer for the App Router views.
 *
 * These helpers run ONLY on the server (imported by Server Components). They assemble the
 * rich, view-ready DTOs each page needs by combining the repositories with the centralized
 * business modules (compliance, streaks, affinity) — the compliance module (requirement 1.4)
 * is the single source of truth for fulfillment, so every view derives its status from it.
 *
 * Schema application is idempotent and cached, so calling {@link ensureSchema} at the top of
 * each entry point is cheap and guarantees the DB is ready on first request.
 */
import { ensureSchema } from "@/lib/db/client";
import {
  getHabitById,
  listHabits,
  listActiveHabits,
  type ListHabitsOptions,
} from "@/lib/db/repositories/habits";
import {
  getCategoryById,
  listCategories,
} from "@/lib/db/repositories/categories";
import { listTasks } from "@/lib/db/repositories/tasks";
import { listRecords } from "@/lib/db/repositories/records";
import { getSnapshotsInRange } from "@/lib/db/repositories/affinity-snapshots";
import { getSettings } from "@/lib/db/repositories/settings";
import {
  computePeriodStatus,
  getHabitPeriodStatus,
  type HabitPeriodStatus,
} from "@/lib/business/compliance";
import { getHabitStreak } from "@/lib/business/streaks";
import { getHabitAffinity, getGlobalAffinity, computeGlobalAffinity } from "@/lib/business/affinity";
import { fromISODate, getPeriodBounds, toISODate } from "@/lib/business/periods";
import { isHabitScheduledForDate } from "@/lib/business/scheduling";
import {
  computeHeatmapDays,
  lastNDaysISO,
  recentClosedPeriods,
  type HeatmapDayCell,
} from "@/lib/business/heatmap";
import { computeCompletionRate } from "@/lib/business/reports";
import { formatPeriodAxisLabel, formatWeekdayAxisLabel } from "@/lib/ui/dates";
import type {
  Category,
  Habit,
  HabitRecord,
  Settings,
  Task,
} from "@/lib/db/types";

/** Trailing calendar days shown in an individual habit heatmap (≈8 weeks). */
export const HABIT_HEATMAP_DAYS = 56;
/** Number of days per row in the combined heatmap (requirement 3 / 7). */
export const COMBINED_HEATMAP_DAYS = 10;
/** Closed natural periods plotted in the completion line chart. */
export const COMPLETION_CHART_PERIODS = 8;
/** Days aggregated in the weekly summary bar chart (requirement 7, planning point 7). */
export const WEEKLY_SUMMARY_DAYS = 7;

/** A habit enriched with everything the cards/detail views need. */
export interface HabitOverview {
  habit: Habit;
  category: Category | null;
  status: HabitPeriodStatus | null;
  streak: number;
}

/** A planned task enriched with its habit + current period status (for the "Hoy" view). */
export interface TaskOverview {
  task: Task;
  habit: Habit;
  category: Category | null;
  status: HabitPeriodStatus | null;
  streak: number;
}

function categoryMap(categories: Category[]): Map<string, Category> {
  return new Map(categories.map((c) => [c.id, c]));
}

/** Resolves the reference date from an optional ISO string, falling back to today. */
export function resolveDate(iso?: string): Date {
  if (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso)) return fromISODate(iso);
  return new Date();
}

/** Builds a {@link HabitOverview} for a single habit for the period containing `date`. */
async function buildHabitOverview(
  habit: Habit,
  categories: Map<string, Category>,
  date: Date,
  now: Date,
): Promise<HabitOverview> {
  const [status, streak] = await Promise.all([
    getHabitPeriodStatus(habit.id, date, now),
    getHabitStreak(habit.id, now),
  ]);
  return {
    habit,
    category: habit.categoryId ? categories.get(habit.categoryId) ?? null : null,
    status,
    streak,
  };
}

/** Overviews for every habit matching `options`, for the period containing `date`. */
export async function getHabitOverviews(
  options: ListHabitsOptions = {},
  date: Date = new Date(),
  now: Date = new Date(),
): Promise<HabitOverview[]> {
  await ensureSchema();
  const [habits, categories] = await Promise.all([listHabits(options), listCategories()]);
  const map = categoryMap(categories);
  return Promise.all(habits.map((h) => buildHabitOverview(h, map, date, now)));
}

/** Active + archived overviews split for the "Objetivos" view (requirement 1.5 / 7.2). */
export async function getObjectivesView(now: Date = new Date()): Promise<{
  active: HabitOverview[];
  archived: HabitOverview[];
}> {
  await ensureSchema();
  const [habits, categories] = await Promise.all([listHabits(), listCategories()]);
  const map = categoryMap(categories);
  const overviews = await Promise.all(habits.map((h) => buildHabitOverview(h, map, now, now)));
  return {
    active: overviews.filter((o) => o.habit.status === "active"),
    archived: overviews.filter((o) => o.habit.status === "archived"),
  };
}

/** Tasks planned/scheduled for `date`, enriched for the "Hoy" view (computed on-the-fly). */
export async function getTasksForDate(
  date: Date,
  now: Date = new Date(),
): Promise<TaskOverview[]> {
  await ensureSchema();
  const dateISO = toISODate(date);
  const [activeHabits, categories, dbTasks] = await Promise.all([
    listActiveHabits(),
    listCategories(),
    listTasks({ from: dateISO, to: dateISO }),
  ]);
  const map = categoryMap(categories);
  const dbTasksMap = new Map(dbTasks.map((t) => [t.habitId, t]));
  const result: TaskOverview[] = [];

  for (const habit of activeHabits) {
    const isScheduled = isHabitScheduledForDate(habit, date);
    const dayRecords = await listRecords({ habitId: habit.id, from: dateISO, to: dateISO });
    const hasRecords = dayRecords.length > 0;
    const dbTask = dbTasksMap.get(habit.id);

    if (!isScheduled && !hasRecords && !dbTask) {
      continue;
    }

    const [status, streak] = await Promise.all([
      getHabitPeriodStatus(habit.id, date, now),
      getHabitStreak(habit.id, now),
    ]);

    let taskStatus: Task["status"] = "pending";
    if (dbTask) {
      taskStatus = dbTask.status;
    } else if (status?.fulfilled) {
      taskStatus = "completed";
    }

    const task: Task = dbTask ?? {
      id: `virtual-${habit.id}-${dateISO}`,
      habitId: habit.id,
      date: dateISO,
      source: "auto",
      status: taskStatus,
      createdAt: dateISO,
      updatedAt: dateISO,
    };

    result.push({
      task,
      habit,
      category: habit.categoryId ? map.get(habit.categoryId) ?? null : null,
      status,
      streak,
    });
  }

  return result;
}

/** ISO dates in [fromISO, toISO] that have at least one planned task or record (for calendar dots). */
export async function getTaskDatesInRange(fromISO: string, toISO: string): Promise<string[]> {
  await ensureSchema();
  const [activeHabits, records, tasks] = await Promise.all([
    listActiveHabits(),
    listRecords({ from: fromISO, to: toISO }),
    listTasks({ from: fromISO, to: toISO }),
  ]);
  const taskDates = new Set<string>();

  for (const t of tasks) taskDates.add(t.date);
  for (const r of records) taskDates.add(r.date);

  const daysISO = lastNDaysISO(100, fromISODate(toISO)).filter((d) => d >= fromISO && d <= toISO);
  for (const habit of activeHabits) {
    for (const dISO of daysISO) {
      if (isHabitScheduledForDate(habit, dISO)) {
        taskDates.add(dISO);
      }
    }
  }
  return [...taskDates];
}

/** Full detail bundle for a single habit (requirement 7.5). */
export interface HabitDetail {
  habit: Habit;
  category: Category | null;
  status: HabitPeriodStatus | null;
  streak: number;
  affinity: number | null;
  records: HabitRecord[];
  tasks: Task[];
}

export async function getHabitDetail(
  id: string,
  now: Date = new Date(),
): Promise<HabitDetail | null> {
  await ensureSchema();
  const habit = await getHabitById(id);
  if (!habit) return null;
  const category = habit.categoryId ? await getCategoryById(habit.categoryId) : null;
  const [status, streak, affinity, records, tasks] = await Promise.all([
    getHabitPeriodStatus(id, now, now),
    getHabitStreak(id, now),
    getHabitAffinity(id, now),
    listRecords({ habitId: id }),
    listTasks({ habitId: id }),
  ]);
  return { habit, category, status, streak, affinity, records, tasks };
}

/** Detail bundle for a single category (requirement 7.5). */
export interface CategoryDetail {
  category: Category;
  habits: HabitOverview[];
}

export async function getCategoryDetail(
  id: string,
  now: Date = new Date(),
): Promise<CategoryDetail | null> {
  await ensureSchema();
  const category = await getCategoryById(id);
  if (!category) return null;
  const [habits, categories] = await Promise.all([
    listHabits({ categoryId: id }),
    listCategories(),
  ]);
  const map = categoryMap(categories);
  const overviews = await Promise.all(habits.map((h) => buildHabitOverview(h, map, now, now)));
  return { category, habits: overviews };
}

/** Aggregated data for the "Estadísticas" view. */
export interface StatsView {
  globalAffinity: number | null;
  habits: Array<{
    habit: Habit;
    category: Category | null;
    streak: number;
    affinity: number | null;
    status: HabitPeriodStatus | null;
  }>;
}

export async function getStatsView(now: Date = new Date()): Promise<StatsView> {
  await ensureSchema();
  const [globalAffinity, habits, categories] = await Promise.all([
    getGlobalAffinity(now),
    listHabits({ status: "active" }),
    listCategories(),
  ]);
  const map = categoryMap(categories);
  const rows = await Promise.all(
    habits.map(async (habit) => {
      const [streak, affinity, status] = await Promise.all([
        getHabitStreak(habit.id, now),
        getHabitAffinity(habit.id, now),
        getHabitPeriodStatus(habit.id, now, now),
      ]);
      return {
        habit,
        category: habit.categoryId ? map.get(habit.categoryId) ?? null : null,
        streak,
        affinity,
        status,
      };
    }),
  );
  return { globalAffinity, habits: rows };
}

/** Trailing days of affinity history shown in the evolution line chart (requirement 6). */
export const AFFINITY_HISTORY_DAYS = 90;

/** One point of the affinity evolution line chart: a persisted daily snapshot. */
export interface AffinityHistoryPoint {
  /** ISO date (YYYY-MM-DD) of the snapshot. */
  date: string;
  /** 0–100 affinity percentage captured that day. */
  affinity: number;
}

/**
 * Global (account-level) affinity history for the evolution chart (requirement 6). Reads the
 * persisted daily snapshots over the last {@link AFFINITY_HISTORY_DAYS} days. The series is only
 * as long as capture has been running (snapshots start from the first daily capture), so it may
 * be empty or sparse at first — the chart handles the <2-points case gracefully.
 */
export async function getGlobalAffinityHistory(
  now: Date = new Date(),
): Promise<AffinityHistoryPoint[]> {
  await ensureSchema();
  const daysISO = lastNDaysISO(AFFINITY_HISTORY_DAYS, now);
  const fromISO = daysISO[0];
  const toISO = daysISO[daysISO.length - 1];
  const snapshots = await getSnapshotsInRange(null, fromISO, toISO);
  return snapshots.map((s) => ({
    date: s.date,
    affinity: Math.round(clamp01(s.affinityValue) * 100),
  }));
}

// ------------------------------------------------------------------
// Heatmaps, completion line chart and weekly summary (requirements 3, 7, 7.1)
// ------------------------------------------------------------------

/**
 * Fetches a habit's records/tasks over `daysISO` and resolves each day into a heatmap cell via
 * the shared {@link computeHeatmapDays} (compliance-consistent). Records are queried from the
 * period start of the first shown day so multi-occurrence cumulative intensity is correct even
 * when the range begins mid-period.
 */
async function heatmapCellsForHabit(
  habit: Habit,
  daysISO: string[],
  now: Date,
): Promise<HeatmapDayCell[]> {
  if (daysISO.length === 0) return [];
  const periodStartISO = getPeriodBounds(habit.recurrencePeriod, fromISODate(daysISO[0])).startISO;
  const lastISO = daysISO[daysISO.length - 1];
  const [records, tasks] = await Promise.all([
    listRecords({ habitId: habit.id, from: periodStartISO, to: lastISO }),
    listTasks({ habitId: habit.id, from: daysISO[0], to: lastISO }),
  ]);
  const plannedDates = new Set(tasks.map((t) => t.date));
  return computeHeatmapDays(habit, records, plannedDates, daysISO, now);
}

/** Individual heatmap cells for one habit over the last {@link HABIT_HEATMAP_DAYS} days. */
export async function getHabitHeatmap(
  habitId: string,
  now: Date = new Date(),
): Promise<HeatmapDayCell[]> {
  await ensureSchema();
  const habit = await getHabitById(habitId);
  if (!habit) return [];
  return heatmapCellsForHabit(habit, lastNDaysISO(HABIT_HEATMAP_DAYS, now), now);
}

/** A single row of the combined heatmap: the habit + its last-10-days cells. */
export interface CombinedHeatmapRow {
  habit: Habit;
  cells: HeatmapDayCell[];
}

/**
 * Combined heatmap (requirement 3): one row per ACTIVE habit, last 10 days as columns. Archived
 * habits are excluded from this at-a-glance comparison.
 */
export async function getCombinedHeatmap(now: Date = new Date()): Promise<CombinedHeatmapRow[]> {
  await ensureSchema();
  const habits = await listActiveHabits();
  const daysISO = lastNDaysISO(COMBINED_HEATMAP_DAYS, now);
  return Promise.all(
    habits.map(async (habit) => ({
      habit,
      cells: await heatmapCellsForHabit(habit, daysISO, now),
    })),
  );
}

/**
 * Category heatmap (requirement 7.5): one row per ACTIVE habit in the category, the last 10 days
 * as columns — the same at-a-glance criterion as {@link getCombinedHeatmap}, scoped to a single
 * category. Each row keeps the habit's own colour (requirement 1.1). Archived habits are excluded.
 */
export async function getCategoryHeatmap(
  categoryId: string,
  now: Date = new Date(),
): Promise<CombinedHeatmapRow[]> {
  await ensureSchema();
  const habits = await listHabits({ categoryId, status: "active" });
  const daysISO = lastNDaysISO(COMBINED_HEATMAP_DAYS, now);
  return Promise.all(
    habits.map(async (habit) => ({
      habit,
      cells: await heatmapCellsForHabit(habit, daysISO, now),
    })),
  );
}

/**
 * Aggregated affinity for a category (requirement 7.5): the average of every ACTIVE habit's
 * affinity in the category over the rolling window. It reuses the per-habit {@link getHabitAffinity}
 * calculation and the same null-skipping average as the global figure ({@link computeGlobalAffinity}),
 * so a category's number is consistent with the global one. Returns null when no habit in the
 * category has evaluable data.
 */
export async function getCategoryAffinity(
  categoryId: string,
  now: Date = new Date(),
): Promise<number | null> {
  await ensureSchema();
  const habits = await listHabits({ categoryId, status: "active" });
  const affinities = await Promise.all(habits.map((h) => getHabitAffinity(h.id, now)));
  return computeGlobalAffinity(affinities);
}

/** One point of the completion line chart (a closed natural period). */
export interface CompletionPoint {
  label: string;
  /** 0–100 completion ratio for the period. */
  ratio: number;
}

/**
 * Completion evolution for one habit across the last {@link COMPLETION_CHART_PERIODS} CLOSED
 * natural periods. Each point's ratio is the period's `progressRatio` from the compliance module
 * (computed on the fly — no historical snapshot table needed).
 */
export async function getHabitCompletionSeries(
  habitId: string,
  now: Date = new Date(),
): Promise<CompletionPoint[]> {
  await ensureSchema();
  const habit = await getHabitById(habitId);
  if (!habit) return [];
  const periods = recentClosedPeriods(habit.recurrencePeriod, COMPLETION_CHART_PERIODS, now);
  return Promise.all(
    periods.map(async (p) => {
      const records = await listRecords({ habitId, from: p.startISO, to: p.endISO });
      const status = computePeriodStatus(habit, records, fromISODate(p.referenceISO), now);
      return {
        label: formatPeriodAxisLabel(habit.recurrencePeriod, p.startISO),
        ratio: Math.round(clamp01(status.progressRatio) * 100),
      };
    }),
  );
}

/** One day's aggregated completion for the weekly summary. */
export interface DailyCompletionPoint {
  dateISO: string;
  label: string;
  /** 0–100 proportion of that day's planned tasks that were completed. */
  ratio: number;
  total: number;
  completed: number;
}

/**
 * Weekly summary (requirement 7, planning point 7): for each of the last 7 days, the proportion
 * of ALL planned tasks completed that day, aggregated across every habit.
 */
export async function getWeeklySummary(now: Date = new Date()): Promise<DailyCompletionPoint[]> {
  await ensureSchema();
  const daysISO = lastNDaysISO(WEEKLY_SUMMARY_DAYS, now);
  return Promise.all(
    daysISO.map(async (dISO) => {
      const tasks = await listTasks({ from: dISO, to: dISO });
      const completion = computeCompletionRate(tasks);
      return {
        dateISO: dISO,
        label: formatWeekdayAxisLabel(dISO),
        ratio: Math.round(completion.rate * 100),
        total: completion.total,
        completed: completion.completed,
      };
    }),
  );
}

function clamp01(n: number): number {
  if (Number.isNaN(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

/** All categories (used by forms + the objetivos/category pages). */
export async function getCategories(): Promise<Category[]> {
  await ensureSchema();
  return listCategories();
}

/** Current settings row (theme/palette/email). */
export async function getCurrentSettings(): Promise<Settings> {
  await ensureSchema();
  return getSettings();
}

/** The period bounds label (start/end ISO) for a habit's recurrence, for detail headers. */
export function periodLabelForHabit(habit: Habit, date: Date = new Date()): {
  startISO: string;
  endISO: string;
} {
  const bounds = getPeriodBounds(habit.recurrencePeriod, date);
  return { startISO: bounds.startISO, endISO: bounds.endISO };
}
