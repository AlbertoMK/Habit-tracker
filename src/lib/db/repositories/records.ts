/**
 * Data-access layer for {@link HabitRecord} entities (actual logged values).
 *
 * A record is created when the user completes a planned task (`taskId` set) or logs a free /
 * unplanned entry (`taskId` null). Both count equally toward period fulfillment (requirement
 * 1.3). The `meetsThreshold` / `countedInPeriod` flags are the compliance module's output
 * (requirement 1.4) — they are stored here but the compliance module is the source of truth
 * and can recompute them via {@link setRecordFlags}.
 */
import { nanoid } from "nanoid";
import { z } from "zod";
import { getDb } from "../client";
import { asString, asStringOrNull, asNumber, asBoolean } from "../mappers";
import type { HabitRecord } from "../types";
import type { Row } from "@libsql/client";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const createRecordSchema = z.object({
  habitId: z.string().trim().min(1, "habitId is required"),
  taskId: z.string().trim().min(1).nullable().optional(),
  date: z.string().regex(ISO_DATE_RE, "Record date must be YYYY-MM-DD"),
  value: z.number().finite("Record value must be a finite number"),
  meetsThreshold: z.boolean().optional(),
  countedInPeriod: z.boolean().optional(),
});

const updateRecordSchema = z.object({
  date: z.string().regex(ISO_DATE_RE, "Record date must be YYYY-MM-DD").optional(),
  value: z.number().finite().optional(),
  meetsThreshold: z.boolean().optional(),
  countedInPeriod: z.boolean().optional(),
});

export type CreateRecordInput = z.infer<typeof createRecordSchema>;
export type UpdateRecordInput = z.infer<typeof updateRecordSchema>;

function mapRecord(row: Row): HabitRecord {
  return {
    id: asString(row, "id"),
    habitId: asString(row, "habit_id"),
    taskId: asStringOrNull(row, "task_id"),
    date: asString(row, "date"),
    value: asNumber(row, "value"),
    meetsThreshold: asBoolean(row, "meets_threshold"),
    countedInPeriod: asBoolean(row, "counted_in_period"),
    createdAt: asString(row, "created_at"),
  };
}

export async function createRecord(input: CreateRecordInput): Promise<HabitRecord> {
  const data = createRecordSchema.parse(input);
  const db = getDb();
  const id = nanoid();
  await db.execute({
    sql: `INSERT INTO records (id, habit_id, task_id, date, value, meets_threshold, counted_in_period)
          VALUES (?, ?, ?, ?, ?, ?, ?)`,
    args: [
      id,
      data.habitId,
      data.taskId ?? null,
      data.date,
      data.value,
      data.meetsThreshold ? 1 : 0,
      data.countedInPeriod === false ? 0 : 1,
    ],
  });
  const created = await getRecordById(id);
  if (!created) throw new Error(`Failed to create record ${id}`);
  return created;
}

export async function getRecordById(id: string): Promise<HabitRecord | null> {
  const db = getDb();
  const res = await db.execute({ sql: `SELECT * FROM records WHERE id = ?`, args: [id] });
  const row = res.rows[0];
  return row ? mapRecord(row) : null;
}

export interface ListRecordsOptions {
  habitId?: string;
  taskId?: string;
  /** Inclusive ISO date lower bound. */
  from?: string;
  /** Inclusive ISO date upper bound. */
  to?: string;
}

export async function listRecords(options: ListRecordsOptions = {}): Promise<HabitRecord[]> {
  const clauses: string[] = [];
  const args: (string | number)[] = [];
  if (options.habitId !== undefined) {
    clauses.push("habit_id = ?");
    args.push(options.habitId);
  }
  if (options.taskId !== undefined) {
    clauses.push("task_id = ?");
    args.push(options.taskId);
  }
  if (options.from !== undefined) {
    clauses.push("date >= ?");
    args.push(options.from);
  }
  if (options.to !== undefined) {
    clauses.push("date <= ?");
    args.push(options.to);
  }
  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const db = getDb();
  // Ordered by date then insertion so "first X" excess logic in individual mode is stable.
  const res = await db.execute({
    sql: `SELECT * FROM records ${where} ORDER BY date ASC, created_at ASC`,
    args,
  });
  return res.rows.map(mapRecord);
}

export async function updateRecord(id: string, input: UpdateRecordInput): Promise<HabitRecord | null> {
  const data = updateRecordSchema.parse(input);
  const sets: string[] = [];
  const args: (string | number)[] = [];
  if (data.date !== undefined) {
    sets.push("date = ?");
    args.push(data.date);
  }
  if (data.value !== undefined) {
    sets.push("value = ?");
    args.push(data.value);
  }
  if (data.meetsThreshold !== undefined) {
    sets.push("meets_threshold = ?");
    args.push(data.meetsThreshold ? 1 : 0);
  }
  if (data.countedInPeriod !== undefined) {
    sets.push("counted_in_period = ?");
    args.push(data.countedInPeriod ? 1 : 0);
  }
  if (sets.length > 0) {
    args.push(id);
    const db = getDb();
    await db.execute({ sql: `UPDATE records SET ${sets.join(", ")} WHERE id = ?`, args });
  }
  return getRecordById(id);
}

/**
 * Persists the compliance module's per-record flags (requirement 1.4). Used to mark excess
 * records in individual mode with `countedInPeriod = false` (requirement 1.3).
 */
export async function setRecordFlags(
  id: string,
  flags: { meetsThreshold: boolean; countedInPeriod: boolean },
): Promise<void> {
  const db = getDb();
  await db.execute({
    sql: `UPDATE records SET meets_threshold = ?, counted_in_period = ? WHERE id = ?`,
    args: [flags.meetsThreshold ? 1 : 0, flags.countedInPeriod ? 1 : 0, id],
  });
}

export async function deleteRecord(id: string): Promise<void> {
  const db = getDb();
  await db.execute({ sql: `DELETE FROM records WHERE id = ?`, args: [id] });
}
