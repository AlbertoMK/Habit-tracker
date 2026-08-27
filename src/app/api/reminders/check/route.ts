/**
 * POST /api/reminders/check — sends reminder emails for habits due right now (requirement 4.2).
 *
 * This is the endpoint an external OS cron job calls periodically (e.g. every 5–15 minutes);
 * the app has no internal scheduler (requirement 4.3). For each active habit whose configured
 * reminder time has passed today and whose task for today is still pending, a reminder email is
 * sent to the configured notification address.
 *
 * No authentication (requirement 4.3): access is protected by the private-network/VPN
 * deployment. Errors are logged with context and returned as descriptive JSON, never a bare 500.
 */
import { NextResponse } from "next/server";
import { ensureSchema } from "@/lib/db/client";
import { sendDueReminders } from "@/lib/business/reminders";
import { logger } from "@/lib/logger";

export async function POST() {
  try {
    await ensureSchema();
    const summary = await sendDueReminders();
    const timestamp = new Date().toISOString();

    // No recipient configured is a client-side configuration gap → 400 with a clear message.
    if (summary.skippedNoRecipient) {
      return NextResponse.json(
        { success: false, reason: "no_recipient", error: "No notification email configured", ...summary, timestamp },
        { status: 400 },
      );
    }

    // Some sends failed → report partial failure with 502 so the cron/monitoring notices.
    if (summary.failed > 0) {
      logger.error("api.reminders.partial_failure", { failed: summary.failed, sent: summary.sent });
      return NextResponse.json(
        { success: false, reason: "send_failed", ...summary, timestamp },
        { status: 502 },
      );
    }

    return NextResponse.json({ success: true, ...summary, timestamp });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "unknown";
    logger.error("api.reminders.unexpected_error", { error: detail });
    return NextResponse.json(
      { success: false, reason: "unexpected_error", error: detail },
      { status: 500 },
    );
  }
}
