/**
 * Data-access layer for {@link AffinitySnapshot} entities (requirement 6 — affinity history).
 *
 * Affinity itself is computed on the fly over a rolling 14-day window (see
 * src/lib/business/affinity.ts); this repository persists a daily point-in-time value of it so
 * its evolution can be charted. A `habitId` of `null` denotes the account-level GLOBAL snapshot.
 *
 * {@link upsertSnapshot} is idempotent per (date, habit): calling it again on the same day for
 * the same habit (or twice for the global snapshot) UPDATES the stored value rather than
 * inserting a duplicate, via `INSERT ... ON CONFLICT DO UPDATE`. The conflict target matches the
 * `(date, COALESCE(habit_id, ''))` unique index in schema.sql, which is what lets the NULL
 * global rows participate in the upsert (a plain unique index treats NULLs as distinct).
 */
import { nanoid } from "nanoid";
import { z } from "zod";
import { getDb } from "../client";
import { asString, asStringOrNull, asNumber } from "../mappers";
import type { AffinitySnapshot } from "../types";
import type { Row } from "@libsql/client";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const upsertSnapshotSchema = z.object({
  date: z.string().regex(ISO_DATE_RE, "Snapshot date must be YYYY-MM-DD"),
  habitId: z.string().trim().min(1).nullable(),
  value: z.number().finite("Affinity value must be a finite number"),
});

function mapSnapshot(row: Row): AffinitySnapshot {
  return {
    id: asString(row, "id"),
    date: asString(row, "date"),
    habitId: asStringOrNull(row, "habit_id"),
    affinityValue: asNumber(row, "affinity_value"),
    createdAt: asString(row, "created_at"),
  };
}

/**
 * Inserts (or, on same-day re-capture, updates) the affinity snapshot for `date` and `habitId`
 * (`null` = global). Idempotent: a second call for the same (date, habit) overwrites the value
 * instead of creating a duplicate row, keeping only the most recent value for that day.
 */
export async function upsertSnapshot(
  date: string,
  habitId: string | null,
  value: number,
): Promise<void> {
  const data = upsertSnapshotSchema.parse({ date, habitId, value });
  const db = getDb();
  await db.execute({
    sql: `INSERT INTO affinity_snapshots (id, date, habit_id, affinity_value)
          VALUES (?, ?, ?, ?)
          ON CONFLICT(date, COALESCE(habit_id, '')) DO UPDATE SET
            affinity_value = excluded.affinity_value`,
    args: [nanoid(), data.date, data.habitId, data.value],
  });
}

/**
 * Returns the snapshots for a habit (`null` = global) within the inclusive ISO date range
 * [fromDate, toDate], ordered chronologically (ascending) so they can be plotted directly.
 */
export async function getSnapshotsInRange(
  habitId: string | null,
  fromDate: string,
  toDate: string,
): Promise<AffinitySnapshot[]> {
  const db = getDb();
  // habit_id IS NULL cannot be matched with "= ?", so branch the predicate explicitly.
  const habitClause = habitId === null ? "habit_id IS NULL" : "habit_id = ?";
  const args: (string | number)[] =
    habitId === null ? [fromDate, toDate] : [habitId, fromDate, toDate];
  const res = await db.execute({
    sql: `SELECT * FROM affinity_snapshots
          WHERE ${habitClause} AND date >= ? AND date <= ?
          ORDER BY date ASC`,
    args,
  });
  return res.rows.map(mapSnapshot);
}
