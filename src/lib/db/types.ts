/**
 * Domain types and enums for the habit tracker.
 *
 * These mirror the SQLite schema in `schema.sql` but expose ergonomic TypeScript
 * shapes (real `boolean`s, parsed arrays) instead of the raw storage representation
 * (SQLite stores booleans as 0/1 integers and arrays as JSON text).
 *
 * The `*Row` types describe the raw shape returned by libsql; the plain domain types
 * (`Habit`, `Task`, ...) are what repositories return after mapping/parsing.
 */

// ------------------------------------------------------------------
// Enum-like unions (declared as const tuples so they can be reused by zod)
// ------------------------------------------------------------------

export const VALUE_TYPES = ["boolean", "numeric"] as const;
export type ValueType = (typeof VALUE_TYPES)[number];

export const THRESHOLD_COMPARATORS = ["min", "max"] as const;
export type ThresholdComparator = (typeof THRESHOLD_COMPARATORS)[number];

export const THRESHOLD_MODES = ["accumulated", "individual"] as const;
export type ThresholdMode = (typeof THRESHOLD_MODES)[number];

export const RECURRENCE_PERIODS = ["day", "week", "month"] as const;
export type RecurrencePeriod = (typeof RECURRENCE_PERIODS)[number];

export const HABIT_STATUSES = ["active", "archived"] as const;
export type HabitStatus = (typeof HABIT_STATUSES)[number];

export const TASK_SOURCES = ["auto", "manual"] as const;
export type TaskSource = (typeof TASK_SOURCES)[number];

export const TASK_STATUSES = ["pending", "completed", "failed"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const THEMES = ["light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

// ------------------------------------------------------------------
// Domain types
// ------------------------------------------------------------------

export interface Category {
  id: string;
  name: string;
  color: string;
  iconId: string;
  createdAt: string;
  updatedAt: string;
}

export interface Habit {
  id: string;
  title: string;
  quote: string | null;
  categoryId: string | null;
  iconId: string;

  /**
   * Per-habit pastel accent colour (hex, e.g. "#B5EAD7"), independent of the category colour
   * (requirement 1.1). Used consistently as the visual accent everywhere the habit is shown
   * (cards, detail header, heatmaps, charts).
   */
  color: string;

  valueType: ValueType;
  numericUnit: string | null;
  numericThreshold: number | null;
  thresholdComparator: ThresholdComparator | null;
  thresholdMode: ThresholdMode | null;

  /**
   * Recurrence is MANDATORY (requirement 1.2): every habit is, by definition, something that
   * repeats, so it always carries a (recurrenceTimes × recurrencePeriod) pair. There is no
   * "habit without recurrence" state.
   */
  recurrencePeriod: RecurrencePeriod;
  recurrenceTimes: number;
  /** ISO weekday numbers [1-7] (Mon..Sun) if manually assigned, else null (auto-assign). */
  manualWeekdays: number[] | null;

  endDate: string | null;
  /** Array of "HH:MM" reminder times, optional. */
  reminderHours: string[] | null;

  status: HabitStatus;
  archivedAt: string | null;

  createdAt: string;
  updatedAt: string;
}

export interface Task {
  id: string;
  habitId: string;
  date: string;
  source: TaskSource;
  status: TaskStatus;
  createdAt: string;
  updatedAt: string;
}

export interface HabitRecord {
  id: string;
  habitId: string;
  taskId: string | null;
  date: string;
  value: number;
  meetsThreshold: boolean;
  countedInPeriod: boolean;
  createdAt: string;
}

export interface PeriodResult {
  id: string;
  habitId: string;
  periodKey: string;
  periodStart: string;
  periodEnd: string;
  fulfilled: boolean;
  progressRatio: number;
  isClosed: boolean;
  computedAt: string;
}

/**
 * A persisted daily snapshot of goal affinity (requirement 6). Unlike the on-the-fly affinity
 * computation (which only yields the CURRENT value over a rolling window), these rows build a
 * historical series so affinity evolution can be charted over time.
 *
 * `habitId` is null for the account-level GLOBAL snapshot, or set for a single habit's snapshot.
 * `affinityValue` is on the 0..1 scale (the raw affinity value, before percent formatting).
 */
export interface AffinitySnapshot {
  id: string;
  date: string;
  habitId: string | null;
  affinityValue: number;
  createdAt: string;
}

export interface Settings {
  id: 1;
  theme: Theme;
  accentColor: string;
  secondaryColor: string;
  dangerColor: string;
  notificationEmail: string | null;
  updatedAt: string;
}
