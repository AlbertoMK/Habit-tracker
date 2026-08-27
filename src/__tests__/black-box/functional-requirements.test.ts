/**
 * BLACK-BOX functional-requirement tests (requirements.md section 9.5).
 *
 * WHY THIS FOLDER / APPROACH
 * --------------------------
 * These tests are deliberately kept separate from the unit tests that live next to each
 * business module (under `src/lib/.../__tests__`). Those unit tests already exercise the INTERNAL
 * logic in isolation (compliance math, scheduling distribution, affinity, streaks, reports,
 * audio). This suite does something different and complementary: it drives the application
 * through its **observable surface** — the Next.js Server Actions in `src/lib/actions/*` and the
 * report API route — against a **real temporary SQLite database**, then verifies the observable
 * outcome (returned result + persisted DB state). Nothing internal is mocked except
 * `next/cache.revalidatePath`, which only exists to talk to the Next.js runtime and is a no-op
 * outside a request/render context.
 *
 * The goal (per 9.5) is a REGRESSION SAFETY NET over the key functional requirements, NOT code
 * coverage and NOT re-testing every internal branch (that is the unit tests' job).
 *
 * DETERMINISM
 * -----------
 * - A single throwaway on-disk SQLite DB is used; every test starts from a clean slate via
 *   `resetDb()` in `beforeEach`, so tests never interfere with each other.
 * - Any assertion whose result depends on "what day is today" uses either a FIXED, injected
 *   reference date (functions that accept a `now`/reference argument) or fake timers pinned to
 *   {@link FIXED_NOW} (for actions that read `new Date()` internally). No uncontrolled
 *   `new Date()` drives an assertion.
 *
 * Scenarios covered (one requirement family each): see the `describe` blocks below.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { FormState } from "@/lib/actions/types";

// `revalidatePath` needs the Next.js request context; stub it so the Server Actions run headless.
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));

// Point the DB client at a unique temp file BEFORE importing anything that calls getDb().
const TMP_DB = path.join(os.tmpdir(), `habit-blackbox-${Date.now()}.db`);
process.env.DATABASE_PATH = TMP_DB;

// A fixed reference instant: Wednesday 2026-08-26, inside the natural week Mon 24 – Sun 30.
const FIXED_NOW = new Date(2026, 7, 26, 12, 0, 0);
const FIXED_TODAY_ISO = "2026-08-26";

// ------------------------------------------------------------------
// Module wiring (dynamic imports so DATABASE_PATH is set first, matching cascade.test.ts).
// ------------------------------------------------------------------
const { ensureSchema, getDb } = await import("@/lib/db/client");

const { createHabitAction, archiveHabitAction, deleteHabitAction } = await import(
  "@/lib/actions/habits"
);
const { createCategoryAction, deleteCategoryAction } = await import("@/lib/actions/categories");
const { completeTaskAction, failTaskAction, confirmReassignmentAction, deleteRecordAction } = await import(
  "@/lib/actions/tasks"
);

const { createHabit, getHabitById, listHabits } = await import("@/lib/db/repositories/habits");
const { createTask, getTaskById, listTasks } = await import("@/lib/db/repositories/tasks");
const { createRecord, getRecordById, listRecords } = await import("@/lib/db/repositories/records");
const { getCategoryById } = await import("@/lib/db/repositories/categories");

const { getHabitPeriodStatus, getAllActiveHabitsStatusForDate } = await import(
  "@/lib/business/compliance"
);
const { getGlobalAffinity } = await import("@/lib/business/affinity");
const { toISODate, fromISODate } = await import("@/lib/business/periods");

const { POST: dailyReportPost } = await import("@/app/api/reports/daily/route");

const IDLE: FormState = { status: "idle" };

// ------------------------------------------------------------------
// Helpers
// ------------------------------------------------------------------

/** Builds a FormData from a flat string map (the shape Server Actions parse). */
function toFormData(fields: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [key, value] of Object.entries(fields)) fd.set(key, value);
  return fd;
}

/** Truncates every table so each test starts from a clean, isolated state. */
async function resetDb(): Promise<void> {
  const db = getDb();
  // Child tables first to respect foreign keys regardless of PRAGMA state.
  await db.execute("DELETE FROM period_results");
  await db.execute("DELETE FROM records");
  await db.execute("DELETE FROM tasks");
  await db.execute("DELETE FROM habits");
  await db.execute("DELETE FROM categories");
  await db.execute("DELETE FROM settings");
  await db.execute("INSERT OR IGNORE INTO settings (id) VALUES (1)");
}

beforeAll(async () => {
  await ensureSchema();
});

beforeEach(async () => {
  await resetDb();
});

afterAll(() => {
  try {
    getDb().close();
  } catch {
    /* already closed */
  }
  for (const suffix of ["", "-wal", "-shm"]) {
    try {
      fs.unlinkSync(TMP_DB + suffix);
    } catch {
      /* ignore missing files */
    }
  }
});

// ==================================================================
// Scenarios that read `new Date()` internally → run under fake time pinned to FIXED_NOW.
// ==================================================================
describe("time-sensitive flows (fixed clock)", () => {
  beforeEach(() => {
    // Fake ONLY Date so libsql's real async I/O (which relies on real timers) keeps working.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(FIXED_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // Requirements 1.1, 1.2, 3.1, 2 (a boolean habit shows up as a pending task in its period).
  it("[1] creating a boolean habit with recurrence plans a pending task in the current period", async () => {
    const result = await createHabitAction(
      IDLE,
      toFormData({
        title: "Beber agua",
        iconId: "run",
        color: "#B5EAD7",
        valueType: "boolean",
        recurrencePeriod: "day",
        recurrenceTimes: "1",
      }),
    );

    expect(result.status).toBe("success");
    if (result.status !== "success" || !result.id) throw new Error("habit was not created");

    const tasks = await listTasks({ habitId: result.id });
    expect(tasks).toHaveLength(1);
    expect(tasks[0].status).toBe("pending");
    expect(tasks[0].date).toBe(FIXED_TODAY_ISO);

    // The centralized compliance module (single source of truth) reports it as not-yet-fulfilled.
    const status = await getHabitPeriodStatus(result.id, FIXED_NOW, FIXED_NOW);
    expect(status?.fulfilled).toBe(false);
  });

  // Requirement 1.5 (editing/removing past records) — deleting the record backing a completed
  // task reverts that task to pending and recomputes the period so nothing is left inconsistent.
  it("[11] deleting a record reverts its completed task to pending and recomputes the period", async () => {
    const habit = await createHabit({
      title: "Meditar",
      iconId: "run",
      color: "#B5EAD7",
      valueType: "boolean",
      recurrencePeriod: "day",
      recurrenceTimes: 1,
    });
    const task = await createTask({ habitId: habit.id, date: FIXED_TODAY_ISO });
    const complete = await completeTaskAction({ taskId: task.id });
    expect(complete.ok).toBe(true);
    if (!complete.ok) throw new Error(complete.error);

    const records = await listRecords({ habitId: habit.id });
    expect(records).toHaveLength(1);

    const result = await deleteRecordAction(records[0].id);
    expect(result.ok).toBe(true);

    expect(await getRecordById(records[0].id)).toBeNull();
    const revertedTask = await getTaskById(task.id);
    expect(revertedTask?.status).toBe("pending");

    const status = await getHabitPeriodStatus(habit.id, FIXED_NOW, FIXED_NOW);
    expect(status?.fulfilled).toBe(false);
  });

  // Requirements 2 ("No voy a completar esta tarea") + 3.2 (reassignment proposal).
  it("[5] failing a task marks it failed and proposes a reassignment to a free day", async () => {
    const habit = await createHabit({
      title: "Correr",
      iconId: "run",
      color: "#B5EAD7",
      valueType: "boolean",
      recurrencePeriod: "week",
      recurrenceTimes: 2,
    });
    const task = await createTask({ habitId: habit.id, date: "2026-08-24" }); // Monday

    const result = await failTaskAction(task.id);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.error);

    const failed = await getTaskById(task.id);
    expect(failed?.status).toBe("failed");

    const proposal = result.data.proposal;
    expect(proposal?.status).toBe("reassign");
    if (proposal?.status !== "reassign") throw new Error("expected a reassignment proposal");

    // Confirming the proposal materializes a new task on the proposed day (never automatic).
    const confirmed = await confirmReassignmentAction({ habitId: habit.id, date: proposal.date });
    expect(confirmed.ok).toBe(true);
    const tasksAfter = await listTasks({ habitId: habit.id });
    expect(tasksAfter.some((t) => t.date === proposal.date && t.status === "pending")).toBe(true);
  });
});

// ==================================================================
// Scenarios driven entirely by injected fixed dates → real time is fine.
// ==================================================================

// Requirement 1.3 — numeric habit with a minimum threshold.
describe("[2] numeric habit with a minimum threshold", () => {
  async function numericMinHabit() {
    return createHabit({
      title: "Correr",
      iconId: "run",
      color: "#B5EAD7",
      valueType: "numeric",
      numericUnit: "km",
      numericThreshold: 5,
      thresholdComparator: "min",
      recurrencePeriod: "week",
      recurrenceTimes: 1,
    });
  }

  it("a value BELOW the threshold is not fulfilled", async () => {
    const habit = await numericMinHabit();
    const task = await createTask({ habitId: habit.id, date: "2026-08-24" });

    const result = await completeTaskAction({ taskId: task.id, value: 3 });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.error);
    expect(result.data.meetsThreshold).toBe(false);
    expect(result.data.fulfilled).toBe(false);

    const status = await getHabitPeriodStatus(habit.id, fromISODate("2026-08-24"));
    expect(status?.fulfilled).toBe(false);
  });

  it("a value ABOVE the threshold is fulfilled", async () => {
    const habit = await numericMinHabit();
    const task = await createTask({ habitId: habit.id, date: "2026-08-24" });

    const result = await completeTaskAction({ taskId: task.id, value: 8 });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.error);
    expect(result.data.meetsThreshold).toBe(true);
    expect(result.data.fulfilled).toBe(true);

    const status = await getHabitPeriodStatus(habit.id, fromISODate("2026-08-24"));
    expect(status?.fulfilled).toBe(true);
  });
});

// Requirement 1.3 — accumulated mode ("X veces / periodo").
describe("[3] numeric habit in ACCUMULATED mode", () => {
  it("individually-short records that SUM to the threshold fulfill the period", async () => {
    const habit = await createHabit({
      title: "Kilómetros semanales",
      iconId: "run",
      color: "#B5EAD7",
      valueType: "numeric",
      numericUnit: "km",
      numericThreshold: 5,
      thresholdComparator: "min",
      thresholdMode: "accumulated",
      recurrencePeriod: "week",
      recurrenceTimes: 3,
    });

    const dates = ["2026-08-24", "2026-08-25", "2026-08-26"];
    let last: Awaited<ReturnType<typeof completeTaskAction>> | undefined;
    for (const date of dates) {
      const task = await createTask({ habitId: habit.id, date });
      last = await completeTaskAction({ taskId: task.id, value: 2 }); // 2 < 5 individually
    }
    if (!last || !last.ok) throw new Error("completion failed");
    expect(last.data.fulfilled).toBe(true); // 2 + 2 + 2 = 6 ≥ 5

    const status = await getHabitPeriodStatus(habit.id, fromISODate("2026-08-24"));
    expect(status?.fulfilled).toBe(true);

    // No single record meets the threshold, yet the period is met — the essence of accumulated.
    const records = await listRecords({ habitId: habit.id });
    expect(records).toHaveLength(3);
    expect(records.every((r) => r.meetsThreshold === false)).toBe(true);
    expect(records.every((r) => r.countedInPeriod === true)).toBe(true);
  });
});

// Requirement 1.3 — individual mode (at least X meet + excess handling).
describe("[4] numeric habit in INDIVIDUAL mode", () => {
  it("is fulfilled once X records individually meet the threshold; extra meeting records are excess", async () => {
    const habit = await createHabit({
      title: "Series de carrera",
      iconId: "run",
      color: "#B5EAD7",
      valueType: "numeric",
      numericUnit: "km",
      numericThreshold: 5,
      thresholdComparator: "min",
      thresholdMode: "individual",
      recurrencePeriod: "week",
      recurrenceTimes: 2,
    });

    // Order by date: 6 (meets), 3 (no), 7 (meets), 8 (meets but excess beyond the 2 required).
    const entries: Array<[string, number]> = [
      ["2026-08-24", 6],
      ["2026-08-25", 3],
      ["2026-08-26", 7],
      ["2026-08-27", 8],
    ];
    let last: Awaited<ReturnType<typeof completeTaskAction>> | undefined;
    for (const [date, value] of entries) {
      const task = await createTask({ habitId: habit.id, date });
      last = await completeTaskAction({ taskId: task.id, value });
    }
    if (!last || !last.ok) throw new Error("completion failed");
    expect(last.data.fulfilled).toBe(true);

    const status = await getHabitPeriodStatus(habit.id, fromISODate("2026-08-24"));
    expect(status?.fulfilled).toBe(true);

    const byValue = new Map((await listRecords({ habitId: habit.id })).map((r) => [r.value, r]));
    // First two meeting records (6, 7) counted; the third meeting record (8) is excess.
    expect(byValue.get(6)).toMatchObject({ meetsThreshold: true, countedInPeriod: true });
    expect(byValue.get(7)).toMatchObject({ meetsThreshold: true, countedInPeriod: true });
    expect(byValue.get(8)).toMatchObject({ meetsThreshold: true, countedInPeriod: false });
    // The non-meeting record stays visible and counted (it is not "excess").
    expect(byValue.get(3)).toMatchObject({ meetsThreshold: false, countedInPeriod: true });
  });
});

// Requirement 1.5 — archiving preserves history but hides the habit from active views.
describe("[6] archiving a habit", () => {
  it("removes it from active views while its records/tasks persist intact", async () => {
    const habit = await createHabit({
      title: "Meditar",
      iconId: "run",
      color: "#B5EAD7",
      valueType: "boolean",
      recurrencePeriod: "day",
      recurrenceTimes: 1,
    });
    const task = await createTask({ habitId: habit.id, date: "2026-08-20" });
    const record = await createRecord({
      habitId: habit.id,
      taskId: task.id,
      date: "2026-08-20",
      value: 1,
      meetsThreshold: true,
    });

    const result = await archiveHabitAction(habit.id);
    expect(result.ok).toBe(true);

    // No longer active…
    const active = await listHabits({ status: "active" });
    expect(active.some((h) => h.id === habit.id)).toBe(false);
    expect((await getHabitById(habit.id))?.status).toBe("archived");
    const activeStatuses = await getAllActiveHabitsStatusForDate(fromISODate("2026-08-20"));
    expect(activeStatuses.some((s) => s.habitId === habit.id)).toBe(false);

    // …but history survives untouched.
    expect(await getRecordById(record.id)).not.toBeNull();
    expect(await listTasks({ habitId: habit.id })).toHaveLength(1);
  });

  // Requirement 1.5 / stale-UI guard: once archived, completing or failing one of the habit's
  // tasks (from an out-of-date tab) must be rejected, not silently applied.
  it("rejects completing or failing a task of an archived habit", async () => {
    const habit = await createHabit({
      title: "Estirar",
      iconId: "run",
      color: "#B5EAD7",
      valueType: "boolean",
      recurrencePeriod: "day",
      recurrenceTimes: 1,
    });
    const task = await createTask({ habitId: habit.id, date: "2026-08-20" });

    expect((await archiveHabitAction(habit.id)).ok).toBe(true);

    const completed = await completeTaskAction({ taskId: task.id });
    expect(completed.ok).toBe(false);
    if (completed.ok) throw new Error("expected completion to be rejected");
    expect(completed.error).toBe("No se puede modificar una tarea de un hábito archivado");

    const failed = await failTaskAction(task.id);
    expect(failed.ok).toBe(false);
    if (failed.ok) throw new Error("expected failure to be rejected");
    expect(failed.error).toBe("No se puede modificar una tarea de un hábito archivado");

    // The mutation was NOT applied: no record was created and the task stays pending.
    expect(await listRecords({ habitId: habit.id })).toHaveLength(0);
    expect((await getTaskById(task.id))?.status).toBe("pending");
  });
});

// Requirement 1.5 — deletion cascades (via the Server Action, not the repository directly).
describe("[7] deleting a habit", () => {
  it("cascades to its tasks and records", async () => {
    const habit = await createHabit({
      title: "Leer",
      iconId: "run",
      color: "#B5EAD7",
      valueType: "boolean",
      recurrencePeriod: "day",
      recurrenceTimes: 1,
    });
    const task = await createTask({ habitId: habit.id, date: "2026-08-20" });
    const record = await createRecord({
      habitId: habit.id,
      taskId: task.id,
      date: "2026-08-20",
      value: 1,
    });

    const result = await deleteHabitAction(habit.id);
    expect(result.ok).toBe(true);

    expect(await getHabitById(habit.id)).toBeNull();
    expect(await getTaskById(task.id)).toBeNull();
    expect(await getRecordById(record.id)).toBeNull();
    expect(await listTasks({ habitId: habit.id })).toHaveLength(0);
    expect(await listRecords({ habitId: habit.id })).toHaveLength(0);
  });
});

// Requirement 1.5 / 5.1 — deleting a category leaves its habits uncategorized (not deleted).
describe("[8] deleting a category", () => {
  it("clears its habits' category without deleting them", async () => {
    const catResult = await createCategoryAction(
      IDLE,
      toFormData({ name: "Salud", color: "#FF6B6B", iconId: "dumbbell" }),
    );
    expect(catResult.status).toBe("success");
    if (catResult.status !== "success" || !catResult.id) throw new Error("category not created");
    const categoryId = catResult.id;

    const habit = await createHabit({
      title: "Estirar",
      iconId: "run",
      color: "#B5EAD7",
      valueType: "boolean",
      categoryId,
      recurrencePeriod: "day",
      recurrenceTimes: 1,
    });
    expect(habit.categoryId).toBe(categoryId);

    const del = await deleteCategoryAction(categoryId);
    expect(del.ok).toBe(true);

    const reloaded = await getHabitById(habit.id);
    expect(reloaded).not.toBeNull();
    expect(reloaded?.categoryId).toBeNull();
    expect(await getCategoryById(categoryId)).toBeNull();
  });
});

// Requirement 6 — global affinity is a bounded consistency score.
describe("[9] global goal affinity", () => {
  it("returns a bounded number after building habits with closed-period history", async () => {
    const now = new Date(2026, 7, 26, 12, 0, 0); // window = Aug 13 – Aug 26 (14 days)

    // Habit A: weekly, fulfilled in the already-closed week Mon 17 – Sun 23.
    const habitA = await createHabit({
      title: "A",
      iconId: "run",
      color: "#B5EAD7",
      valueType: "boolean",
      recurrencePeriod: "week",
      recurrenceTimes: 1,
    });
    await createTask({ habitId: habitA.id, date: "2026-08-18" });
    await createRecord({
      habitId: habitA.id,
      taskId: null,
      date: "2026-08-18",
      value: 1,
      meetsThreshold: true,
      countedInPeriod: true,
    });

    // Habit B: weekly, expected (had a task) but NOT completed in that same closed week.
    const habitB = await createHabit({
      title: "B",
      iconId: "run",
      color: "#B5EAD7",
      valueType: "boolean",
      recurrencePeriod: "week",
      recurrenceTimes: 1,
    });
    await createTask({ habitId: habitB.id, date: "2026-08-19" });

    const affinity = await getGlobalAffinity(now);
    expect(affinity).not.toBeNull();
    // Convention check: the implementation returns a 0..1 fraction (not a 0..100 percentage).
    expect(affinity!).toBeGreaterThanOrEqual(0);
    expect(affinity!).toBeLessThanOrEqual(1);
    // A fulfilled (1) + B failed (0) → global average 0.5.
    expect(affinity!).toBeCloseTo(0.5, 5);
  });
});

// Requirement 4.3 / 9.2 — report endpoint fails cleanly (400) when no email is configured.
describe("[10] daily report endpoint with no email configured", () => {
  it("responds 400 without throwing an unhandled exception", async () => {
    const response = await dailyReportPost();
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.success).toBe(false);
    expect(body.reason).toBe("no_recipient");
  });
});
