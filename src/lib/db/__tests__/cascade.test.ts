/**
 * Integration test verifying the schema's referential actions actually fire (requirement 1.5 / 8):
 *  - Deleting a habit cascades to its tasks and records (ON DELETE CASCADE).
 *  - Deleting a category sets its habits' category_id to NULL (ON DELETE SET NULL).
 *
 * Runs against a throwaway on-disk SQLite DB so it exercises the real libsql client + schema.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Point the client at a unique temp DB BEFORE importing anything that calls getDb().
const TMP_DB = path.join(os.tmpdir(), `habit-cascade-${Date.now()}.db`);
process.env.DATABASE_PATH = TMP_DB;

const { ensureSchema, getDb } = await import("../client");
const { createCategory } = await import("../repositories/categories");
const { createHabit, getHabitById, deleteHabit } = await import("../repositories/habits");
const { createTask, getTaskById } = await import("../repositories/tasks");
const { createRecord, getRecordById } = await import("../repositories/records");
const { deleteCategory } = await import("../repositories/categories");

beforeAll(async () => {
  await ensureSchema();
});

afterAll(() => {
  for (const suffix of ["", "-wal", "-shm"]) {
    try {
      fs.unlinkSync(TMP_DB + suffix);
    } catch {
      /* ignore missing files */
    }
  }
});

describe("cascade delete of a habit (ON DELETE CASCADE)", () => {
  it("removes associated tasks and records", async () => {
    const habit = await createHabit({ title: "Cascade me", iconId: "run", color: "#B5EAD7", valueType: "boolean", recurrencePeriod: "day", recurrenceTimes: 1 });
    const task = await createTask({ habitId: habit.id, date: "2026-08-27" });
    const record = await createRecord({ habitId: habit.id, taskId: task.id, date: "2026-08-27", value: 1 });

    await deleteHabit(habit.id);

    expect(await getHabitById(habit.id)).toBeNull();
    expect(await getTaskById(task.id)).toBeNull();
    expect(await getRecordById(record.id)).toBeNull();
  });
});

describe("delete of a category (ON DELETE SET NULL)", () => {
  it("keeps its habits but clears their category_id", async () => {
    const category = await createCategory({ name: "Sport", color: "#58CC02", iconId: "dumbbell" });
    const habit = await createHabit({
      title: "Belongs to category",
      iconId: "run",
      color: "#B5EAD7",
      valueType: "boolean",
      categoryId: category.id,
      recurrencePeriod: "day",
      recurrenceTimes: 1,
    });
    expect(habit.categoryId).toBe(category.id);

    await deleteCategory(category.id);

    const reloaded = await getHabitById(habit.id);
    expect(reloaded).not.toBeNull();
    expect(reloaded!.categoryId).toBeNull();
  });
});

// Ensure the DB connection doesn't hold the process open after the suite.
afterAll(() => {
  try {
    getDb().close();
  } catch {
    /* already closed */
  }
});
