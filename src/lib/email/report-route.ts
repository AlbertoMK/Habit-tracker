/**
 * Shared handler for the report endpoints (requirement 4.3).
 *
 * The daily/weekly/monthly routes differ only in their report type, so they all delegate here.
 * This maps the {@link sendReport} discriminated result to an appropriate HTTP status and a
 * JSON body carrying the outcome (success/error, recipient, timestamp, type). Errors are logged
 * with context instead of surfacing a bare 500.
 *
 * No authentication (requirement 4.3): access protection is delegated to the private-network /
 * VPN deployment, so no token/secret is checked here by design.
 */
import { NextResponse } from "next/server";
import { ensureSchema } from "@/lib/db/client";
import { sendReport } from "@/lib/email/report-service";
import type { ReportType } from "@/lib/business/reports";
import { logger } from "@/lib/logger";

/** HTTP status per failure reason. */
const STATUS_BY_REASON: Record<string, number> = {
  no_recipient: 400, // client-side config gap: no notification email set
  not_configured: 503, // server-side config gap: SMTP env vars missing
  send_failed: 502, // upstream SMTP error
};

export async function handleReportRequest(type: ReportType): Promise<NextResponse> {
  try {
    await ensureSchema();
    const result = await sendReport(type);

    if (result.ok) {
      return NextResponse.json({
        success: true,
        type: result.type,
        recipient: result.recipient,
        timestamp: result.timestamp,
      });
    }

    logger.error("api.reports.send_failed", {
      type: result.type,
      reason: result.reason,
      error: result.error,
    });
    const status = STATUS_BY_REASON[result.reason] ?? 500;
    return NextResponse.json(
      {
        success: false,
        type: result.type,
        reason: result.reason,
        error: result.error,
        recipient: result.recipient,
        timestamp: result.timestamp,
      },
      { status },
    );
  } catch (error) {
    const detail = error instanceof Error ? error.message : "unknown";
    logger.error("api.reports.unexpected_error", { type, error: detail });
    return NextResponse.json(
      { success: false, type, reason: "unexpected_error", error: detail },
      { status: 500 },
    );
  }
}
