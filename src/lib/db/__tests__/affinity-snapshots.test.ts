/**
 * Tests for the affinity-history persistence layer (requirement 6):
 *  - the affinity_snapshots repository (upsert idempotency + range queries), and
 *  - captureAffinitySnapshot (a same-day re-capture updates values instead of duplicating rows).
 *
 * Runs against a throwaway on-disk SQLite DB (same pattern as cascade.test.ts) so it exercises
 * the real libsql client, the `(date, COALESCE(habit_id, ''))` unique index and the ON CONFLICT
 * upsert end to end.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Point the client at a unique temp DB BEFORE importing anything that calls getDb().
const TMP_DB = path.join(os.tmpdir(), `habit-affinity-snapshots-${Date.now()}.db`);
process.env.DATABASE_PATH = TMP_DB;

const { ensureSchema, getDb } = await import("../client");
const { createHabit } = await import("../repositories/habits");
const { createTask } = await import("../repositories/tasks");
const { createRecord } = await import("../repositories/records");
const { upsertSnapshot, getSnapshotsInRange } = await import(
  "../repositories/affinity-snapshots"
);
const { captureAffinitySnapshot } = await import("../../business/affinity-history");

beforeAll(async () => {
  await ensureSchema();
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

async function countSnapshots(): Promise<number> {
  const res = await getDb().execute("SELECT COUNT(*) AS c FROM affinity_snapshots");
  return Number(res.rows[0].c);
}

describe("affinity_snapshots repository", () => {
  it("upsertSnapshot inserts once then UPDATEs (idempotent) for the global snapshot", async () => {
    const date = "2026-01-10";
    await upsertSnapshot(date, null, 0.5);
    let rows = await getSnapshotsInRange(null, date, date);
    expect(rows).toHaveLength(1);
    expect(rows[0].affinityValue).toBeCloseTo(0.5);
    expect(rows[0].habitId).toBeNull();

    // Same (date, global) again → updates the value, does NOT duplicate.
    await upsertSnapshot(date, null, 0.8);
    rows = await getSnapshotsInRange(null, date, date);
    expect(rows).toHaveLength(1);
    expect(rows[0].affinityValue).toBeCloseTo(0.8);
  });

  it("keeps global and per-habit snapshots for the same date independent", async () => {
    const habit = await createHabit({
      title: "Read",
      iconId: "run",
      color: "#B5EAD7",
      valueType: "boolean",
      recurrencePeriod: "day",
      recurrenceTimes: 1,
    });
    const date = "2026-02-01";
    await upsertSnapshot(date, null, 0.4);
    await upsertSnapshot(date, habit.id, 0.9);

    const globalRows = await getSnapshotsInRange(null, date, date);
    const habitRows = await getSnapshotsInRange(habit.id, date, date);
    expect(globalRows).toHaveLength(1);
    expect(globalRows[0].affinityValue).toBeCloseTo(0.4);
    expect(habitRows).toHaveLength(1);
    expect(habitRows[0].affinityValue).toBeCloseTo(0.9);
    expect(habitRows[0].habitId).toBe(habit.id);
  });

  it("getSnapshotsInRange filters by inclusive date range and orders ascending", async () => {
    // Use a distinct habit so this range is isolated from other tests.
    const habit = await createHabit({
      title: "Range habit",
      iconId: "run",
      color: "#B5EAD7",
      valueType: "boolean",
      recurrencePeriod: "day",
      recurrenceTimes: 1,
    });
    await upsertSnapshot("2026-03-03", habit.id, 0.3);
    await upsertSnapshot("2026-03-01", habit.id, 0.1);
    await upsertSnapshot("2026-03-02", habit.id, 0.2);
    await upsertSnapshot("2026-03-05", habit.id, 0.5); // outside the queried range

    const rows = await getSnapshotsInRange(habit.id, "2026-03-01", "2026-03-03");
    expect(rows.map((r) => r.date)).toEqual(["2026-03-01", "2026-03-02", "2026-03-03"]);
  });
});

describe("captureAffinitySnapshot", () => {
  it("is idempotent: calling it twice on the same day does not duplicate rows", async () => {
    // A boolean day-habit fulfilled on a prior CLOSED day yields a non-null affinity in the
    // 14-day window, so the capture actually persists a global + per-habit snapshot.
    const now = new Date(2026, 6, 15, 12, 0, 0); // 2026-07-15 (local)
    const habit = await createHabit({
      title: "Meditate",
      iconId: "run",
      color: "#C7CEEA",
      valueType: "boolean",
      recurrencePeriod: "day",
      recurrenceTimes: 1,
    });
    // Yesterday (closed) with a completed occurrence.
    await createTask({ habitId: habit.id, date: "2026-07-14" });
    await createRecord({ habitId: habit.id, date: "2026-07-14", value: 1 });

    const before = await countSnapshots();
    await captureAffinitySnapshot(now);
    const afterFirst = await countSnapshots();
    const insertedByFirst = afterFirst - before;
    // Exactly the global snapshot + this one active habit's snapshot were added.
    expect(insertedByFirst).toBe(2);

    // Second capture on the SAME day must not add any new rows (idempotent upsert).
    await captureAffinitySnapshot(now);
    const afterSecond = await countSnapshots();
    expect(afterSecond).toBe(afterFirst);

    // The captured global value equals the current global affinity (1.0 here → stored as 1).
    const globalRows = await getSnapshotsInRange(null, "2026-07-15", "2026-07-15");
    expect(globalRows).toHaveLength(1);
    expect(globalRows[0].affinityValue).toBeCloseTo(1);
  });
});
