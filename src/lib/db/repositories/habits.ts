/**
 * Data-access layer for {@link Habit} entities, plus lifecycle operations
 * (archive / reactivate / cascade delete) required by requirement 1.5.
 *
 * Inputs are validated with zod, including cross-field rules (numeric habits need a unit,
 * threshold and comparator; multi-occurrence numeric habits need a threshold mode). Recurrence
 * (period + count) is mandatory for every habit (requirement 1.2). IDs come from nanoid.
 */
import { nanoid } from "nanoid";
import { z } from "zod";
import { getDb } from "../client";
import { HEX_COLOR_RE } from "../../design/palette";
import {
  asString,
  asStringOrNull,
  asNumber,
  asNumberOrNull,
  asJsonArrayOrNull,
} from "../mappers";
import {
  RECURRENCE_PERIODS,
  THRESHOLD_COMPARATORS,
  THRESHOLD_MODES,
  VALUE_TYPES,
  type Habit,
} from "../types";
import type { Row } from "@libsql/client";

const HH_MM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

const baseHabitSchema = z.object({
  title: z.string().trim().min(1, "Habit title is required"),
  quote: z.string().trim().min(1).nullable().optional(),
  categoryId: z.string().trim().min(1).nullable().optional(),
  iconId: z.string().trim().min(1, "Habit iconId is required"),

  // Per-habit accent colour (requirement 1.1): mandatory, must be a 6-digit hex string.
  color: z
    .string()
    .trim()
    .regex(HEX_COLOR_RE, "Habit color must be a hex colour like #B5EAD7"),

  valueType: z.enum(VALUE_TYPES),
  numericUnit: z.string().trim().min(1).nullable().optional(),
  numericThreshold: z.number().finite().nullable().optional(),
  thresholdComparator: z.enum(THRESHOLD_COMPARATORS).nullable().optional(),
  thresholdMode: z.enum(THRESHOLD_MODES).nullable().optional(),

  recurrencePeriod: z.enum(RECURRENCE_PERIODS, {
    message: "Recurrence period is required and must be one of day|week|month",
  }),
  recurrenceTimes: z
    .number({ message: "Recurrence times is required" })
    .int("Recurrence times must be an integer")
    .positive("Recurrence times must be a positive number"),
  manualWeekdays: z
    .array(z.number().int().min(1, "Weekday must be 1-7").max(7, "Weekday must be 1-7"))
    .nullable()
    .optional(),

  endDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "endDate must be YYYY-MM-DD")
    .nullable()
    .optional(),
  reminderHours: z
    .array(z.string().regex(HH_MM_RE, "Reminder must be HH:MM (24h)"))
    .nullable()
    .optional(),
});

/**
 * Cross-field validation shared by create/update. Returns a list of human-readable error
 * messages (empty when valid). Applied against the *effective* habit shape so partial updates
 * are validated against merged state.
 */
function collectHabitRuleErrors(data: {
  valueType?: string;
  numericUnit?: string | null;
  numericThreshold?: number | null;
  thresholdComparator?: string | null;
  thresholdMode?: string | null;
  recurrencePeriod?: string | null;
  recurrenceTimes?: number | null;
}): string[] {
  const errors: string[] = [];
  if (data.valueType === "numeric") {
    if (data.numericUnit == null) errors.push("Numeric habits require a unit");
    if (data.numericThreshold == null) errors.push("Numeric habits require a threshold");
    if (data.thresholdComparator == null) {
      errors.push("Numeric habits require a comparator (min|max)");
    }
    // Threshold mode is only meaningful for multi-occurrence numeric habits.
    if ((data.recurrenceTimes ?? 1) > 1 && data.thresholdMode == null) {
      errors.push("Multi-occurrence numeric habits require a thresholdMode (accumulated|individual)");
    }
  }
  // Recurrence (period + count) is mandatory and enforced by the schema, so there is no longer
  // an optional-pairing rule to check here.
  return errors;
}

const createHabitSchema = baseHabitSchema.superRefine((data, ctx) => {
  for (const message of collectHabitRuleErrors(data)) {
    ctx.addIssue({ code: "custom", message });
  }
});
const updateHabitSchema = baseHabitSchema.partial();

export type CreateHabitInput = z.infer<typeof createHabitSchema>;
export type UpdateHabitInput = z.infer<typeof updateHabitSchema>;

function mapHabit(row: Row): Habit {
  return {
    id: asString(row, "id"),
    title: asString(row, "title"),
    quote: asStringOrNull(row, "quote"),
    categoryId: asStringOrNull(row, "category_id"),
    iconId: asString(row, "icon_id"),
    color: asString(row, "color"),
    valueType: asString(row, "value_type") as Habit["valueType"],
    numericUnit: asStringOrNull(row, "numeric_unit"),
    numericThreshold: asNumberOrNull(row, "numeric_threshold"),
    thresholdComparator: asStringOrNull(row, "threshold_comparator") as Habit["thresholdComparator"],
    thresholdMode: asStringOrNull(row, "threshold_mode") as Habit["thresholdMode"],
    recurrencePeriod: asString(row, "recurrence_period") as Habit["recurrencePeriod"],
    recurrenceTimes: asNumber(row, "recurrence_times"),
    manualWeekdays: asJsonArrayOrNull<number>(row, "manual_weekdays"),
    endDate: asStringOrNull(row, "end_date"),
    reminderHours: asJsonArrayOrNull<string>(row, "reminder_hours"),
    status: asString(row, "status") as Habit["status"],
    archivedAt: asStringOrNull(row, "archived_at"),
    createdAt: asString(row, "created_at"),
    updatedAt: asString(row, "updated_at"),
  };
}

function jsonOrNull(value: unknown[] | null | undefined): string | null {
  return value == null ? null : JSON.stringify(value);
}

export async function createHabit(input: CreateHabitInput): Promise<Habit> {
  const data = createHabitSchema.parse(input);
  const db = getDb();
  const id = nanoid();
  await db.execute({
    sql: `INSERT INTO habits (
            id, title, quote, category_id, icon_id,
            value_type, numeric_unit, numeric_threshold, threshold_comparator, threshold_mode,
            recurrence_period, recurrence_times, manual_weekdays, end_date, reminder_hours, color
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      id,
      data.title,
      data.quote ?? null,
      data.categoryId ?? null,
      data.iconId,
      data.valueType,
      data.numericUnit ?? null,
      data.numericThreshold ?? null,
      data.thresholdComparator ?? null,
      data.thresholdMode ?? null,
      data.recurrencePeriod,
      data.recurrenceTimes,
      jsonOrNull(data.manualWeekdays),
      data.endDate ?? null,
      jsonOrNull(data.reminderHours),
      data.color,
    ],
  });
  const created = await getHabitById(id);
  if (!created) throw new Error(`Failed to create habit ${id}`);
  return created;
}

export async function getHabitById(id: string): Promise<Habit | null> {
  const db = getDb();
  const res = await db.execute({ sql: `SELECT * FROM habits WHERE id = ?`, args: [id] });
  const row = res.rows[0];
  return row ? mapHabit(row) : null;
}

export interface ListHabitsOptions {
  /** Filter by status. Omit for all habits. */
  status?: Habit["status"];
  categoryId?: string | null;
}

export async function listHabits(options: ListHabitsOptions = {}): Promise<Habit[]> {
  const clauses: string[] = [];
  const args: (string | number | null)[] = [];
  if (options.status !== undefined) {
    clauses.push("status = ?");
    args.push(options.status);
  }
  if (options.categoryId !== undefined) {
    if (options.categoryId === null) {
      clauses.push("category_id IS NULL");
    } else {
      clauses.push("category_id = ?");
      args.push(options.categoryId);
    }
  }
  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const db = getDb();
  const res = await db.execute({
    sql: `SELECT * FROM habits ${where} ORDER BY created_at ASC`,
    args,
  });
  return res.rows.map(mapHabit);
}

/** Convenience: active habits only (used by scheduling, affinity, reminders, "Hoy"). */
export function listActiveHabits(): Promise<Habit[]> {
  return listHabits({ status: "active" });
}

export async function updateHabit(id: string, input: UpdateHabitInput): Promise<Habit | null> {
  const partial = updateHabitSchema.parse(input);

  // Validate cross-field rules against the merged (existing + patch) shape so a partial
  // update can't leave the row in an invalid combination (e.g. numeric without a unit).
  const existing = await getHabitById(id);
  if (!existing) return null;
  const merged = { ...existing, ...partial };
  const ruleErrors = collectHabitRuleErrors(merged);
  if (ruleErrors.length > 0) {
    throw new Error(`Invalid habit update: ${ruleErrors.join("; ")}`);
  }

  const columnMap: Record<string, string> = {
    title: "title",
    quote: "quote",
    categoryId: "category_id",
    iconId: "icon_id",
    color: "color",
    valueType: "value_type",
    numericUnit: "numeric_unit",
    numericThreshold: "numeric_threshold",
    thresholdComparator: "threshold_comparator",
    thresholdMode: "threshold_mode",
    recurrencePeriod: "recurrence_period",
    recurrenceTimes: "recurrence_times",
    endDate: "end_date",
  };

  const sets: string[] = [];
  const args: (string | number | null)[] = [];
  for (const [key, column] of Object.entries(columnMap)) {
    if (key in partial) {
      const value = (partial as Record<string, unknown>)[key];
      sets.push(`${column} = ?`);
      args.push((value as string | number | null) ?? null);
    }
  }
  if ("manualWeekdays" in partial) {
    sets.push("manual_weekdays = ?");
    args.push(jsonOrNull(partial.manualWeekdays));
  }
  if ("reminderHours" in partial) {
    sets.push("reminder_hours = ?");
    args.push(jsonOrNull(partial.reminderHours));
  }

  if (sets.length > 0) {
    sets.push("updated_at = ?");
    args.push(new Date().toISOString());
    args.push(id);
    const db = getDb();
    await db.execute({ sql: `UPDATE habits SET ${sets.join(", ")} WHERE id = ?`, args });
  }
  return getHabitById(id);
}

/**
 * Archives a habit (requirement 1.5). This is NOT deletion: it sets status='archived' and
 * stamps archived_at. Callers (scheduling, reminders, affinity) exclude archived habits from
 * forward-looking flows, but all historical tasks/records remain intact and queryable.
 */
export async function archiveHabit(id: string): Promise<Habit | null> {
  const db = getDb();
  const now = new Date().toISOString();
  await db.execute({
    sql: `UPDATE habits SET status = 'archived', archived_at = ?, updated_at = ? WHERE id = ?`,
    args: [now, now, id],
  });
  return getHabitById(id);
}

/**
 * Reactivates a previously archived habit (requirement 1.5): it is planned and counted again
 * from the reactivation date onward. Clears archived_at.
 */
export async function reactivateHabit(id: string): Promise<Habit | null> {
  const db = getDb();
  const now = new Date().toISOString();
  await db.execute({
    sql: `UPDATE habits SET status = 'active', archived_at = NULL, updated_at = ? WHERE id = ?`,
    args: [now, id],
  });
  return getHabitById(id);
}

/**
 * Destructive cascade delete (requirement 1.5): removing a habit removes all its tasks and
 * records automatically via `ON DELETE CASCADE` in the schema. No history is preserved.
 */
export async function deleteHabit(id: string): Promise<void> {
  const db = getDb();
  await db.execute({ sql: `DELETE FROM habits WHERE id = ?`, args: [id] });
}
