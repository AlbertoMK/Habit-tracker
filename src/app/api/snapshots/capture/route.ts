/**
 * POST /api/snapshots/capture — persists today's affinity snapshot (requirement 6).
 *
 * Affinity is computed on the fly over a rolling 14-day window, so it has no history on its own.
 * This endpoint captures a point-in-time reading (global + per active habit) and stores it, so
 * affinity evolution can be charted over time. It is idempotent: re-invoking it the same day
 * updates the day's values rather than duplicating rows.
 *
 * The app has no internal scheduler (requirement 4.3): this is meant to be triggered once a day
 * by an external OS cron job (e.g. at midnight), alongside the reminder/report crons documented
 * in README.md. No authentication (requirement 4.3): access is protected by the
 * private-network/VPN deployment. Errors are logged with context and returned as descriptive
 * JSON, never a bare 500.
 */
import { NextResponse } from "next/server";
import { ensureSchema } from "@/lib/db/client";
import { captureAffinitySnapshot } from "@/lib/business/affinity-history";
import { logger } from "@/lib/logger";

export async function POST() {
  try {
    await ensureSchema();
    await captureAffinitySnapshot();
    return NextResponse.json({ success: true, timestamp: new Date().toISOString() });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "unknown";
    logger.error("api.snapshots.capture.unexpected_error", { error: detail });
    return NextResponse.json(
      { success: false, reason: "unexpected_error", error: detail },
      { status: 500 },
    );
  }
}
