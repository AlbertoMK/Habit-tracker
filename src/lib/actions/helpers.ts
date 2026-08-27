/**
 * Internal action helpers (server-only): recompute + materialize derived compliance state.
 *
 * After any record change the compliance module (requirement 1.4) must recompute the affected
 * period and persist its outputs: the per-record flags (meetsThreshold / countedInPeriod, which
 * drive individual-mode "excess" records) and the cached period_results row (used by streaks,
 * affinity and stats). This helper centralizes that so every mutating action stays consistent.
 */
import {
  getHabitPeriodStatus,
  persistPeriodResult,
  syncRecordFlags,
  type HabitPeriodStatus,
} from "@/lib/business/compliance";
import { ZodError } from "zod";

/**
 * Recomputes the habit's period status for `date`, then persists the record flags and the
 * cached period result. Returns the freshly computed status (or null if the habit is gone).
 */
export async function recomputeAndPersist(
  habitId: string,
  date: Date,
  now: Date = new Date(),
): Promise<HabitPeriodStatus | null> {
  const status = await getHabitPeriodStatus(habitId, date, now);
  if (!status) return null;
  await syncRecordFlags(status);
  await persistPeriodResult(status);
  return status;
}

/** Extracts a human-readable message from an unknown thrown error (zod, DB, etc.). */
export function toErrorMessage(error: unknown, fallback: string): string {
  // A ZodError's `.message` is a JSON dump of the raw issues array, which is unreadable for
  // end users. Flatten it into "path: message" fragments joined by "; " instead.
  if (error instanceof ZodError) {
    const readable = error.issues
      .map((issue) => {
        const path = issue.path.join(".");
        return path ? `${path}: ${issue.message}` : issue.message;
      })
      .join("; ");
    return readable.length > 0 ? readable : fallback;
  }
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}
