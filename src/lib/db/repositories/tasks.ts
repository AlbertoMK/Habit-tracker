/**
 * Data-access layer for {@link Task} entities (planned occurrences of a habit on a date).
 *
 * The schema enforces at most one task per (habit, date) via a unique index, matching the
 * rule in requirement 1.2 ("no more than one task per day" except daily recurrence — daily
 * habits are represented by a single task per day, which still satisfies the constraint).
 */
import { nanoid } from "nanoid";
import { z } from "zod";
import { getDb } from "../client";
import { asString } from "../mappers";
import { TASK_SOURCES, TASK_STATUSES, type Task } from "../types";
import type { Row } from "@libsql/client";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const createTaskSchema = z.object({
  habitId: z.string().trim().min(1, "habitId is required"),
  date: z.string().regex(ISO_DATE_RE, "Task date must be YYYY-MM-DD"),
  source: z.enum(TASK_SOURCES).optional(),
  status: z.enum(TASK_STATUSES).optional(),
});

const updateTaskSchema = z.object({
  date: z.string().regex(ISO_DATE_RE, "Task date must be YYYY-MM-DD").optional(),
  source: z.enum(TASK_SOURCES).optional(),
  status: z.enum(TASK_STATUSES).optional(),
});

export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;

function mapTask(row: Row): Task {
  return {
    id: asString(row, "id"),
    habitId: asString(row, "habit_id"),
    date: asString(row, "date"),
    source: asString(row, "source") as Task["source"],
    status: asString(row, "status") as Task["status"],
    createdAt: asString(row, "created_at"),
    updatedAt: asString(row, "updated_at"),
  };
}

export async function createTask(input: CreateTaskInput): Promise<Task> {
  const data = createTaskSchema.parse(input);
  const db = getDb();
  const id = nanoid();
  await db.execute({
    sql: `INSERT INTO tasks (id, habit_id, date, source, status) VALUES (?, ?, ?, ?, ?)`,
    args: [id, data.habitId, data.date, data.source ?? "auto", data.status ?? "pending"],
  });
  const created = await getTaskById(id);
  if (!created) throw new Error(`Failed to create task ${id}`);
  return created;
}

export async function getTaskById(id: string): Promise<Task | null> {
  const db = getDb();
  const res = await db.execute({ sql: `SELECT * FROM tasks WHERE id = ?`, args: [id] });
  const row = res.rows[0];
  return row ? mapTask(row) : null;
}

export interface ListTasksOptions {
  habitId?: string;
  /** Inclusive ISO date lower bound. */
  from?: string;
  /** Inclusive ISO date upper bound. */
  to?: string;
  status?: Task["status"];
}

export async function listTasks(options: ListTasksOptions = {}): Promise<Task[]> {
  const clauses: string[] = [];
  const args: (string | number)[] = [];
  if (options.habitId !== undefined) {
    clauses.push("habit_id = ?");
    args.push(options.habitId);
  }
  if (options.from !== undefined) {
    clauses.push("date >= ?");
    args.push(options.from);
  }
  if (options.to !== undefined) {
    clauses.push("date <= ?");
    args.push(options.to);
  }
  if (options.status !== undefined) {
    clauses.push("status = ?");
    args.push(options.status);
  }
  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const db = getDb();
  const res = await db.execute({
    sql: `SELECT * FROM tasks ${where} ORDER BY date ASC, created_at ASC`,
    args,
  });
  return res.rows.map(mapTask);
}

export async function updateTask(id: string, input: UpdateTaskInput): Promise<Task | null> {
  const data = updateTaskSchema.parse(input);
  const sets: string[] = [];
  const args: (string | number)[] = [];
  if (data.date !== undefined) {
    sets.push("date = ?");
    args.push(data.date);
  }
  if (data.source !== undefined) {
    sets.push("source = ?");
    args.push(data.source);
  }
  if (data.status !== undefined) {
    sets.push("status = ?");
    args.push(data.status);
  }
  if (sets.length > 0) {
    sets.push("updated_at = ?");
    args.push(new Date().toISOString());
    args.push(id);
    const db = getDb();
    await db.execute({ sql: `UPDATE tasks SET ${sets.join(", ")} WHERE id = ?`, args });
  }
  return getTaskById(id);
}

export async function deleteTask(id: string): Promise<void> {
  const db = getDb();
  await db.execute({ sql: `DELETE FROM tasks WHERE id = ?`, args: [id] });
}
