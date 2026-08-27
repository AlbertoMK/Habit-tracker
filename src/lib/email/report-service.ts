/**
 * Report send orchestration (requirement 4.3).
 *
 * Thin glue that ties together the three independently-testable pieces:
 *   1. {@link buildReportData} — gathers the data model from the DB (no SMTP).
 *   2. {@link renderReportEmail} — turns the model into HTML (pure, no SMTP).
 *   3. {@link sendEmail} — actually sends via Gmail SMTP.
 *
 * Keeping this separate lets the data and template layers be unit-tested offline, while this
 * function is exercised through the API routes. It resolves the recipient from Settings and
 * fails in a controlled way (never throws) when no recipient/credentials are available.
 */
import { getSettings } from "../db/repositories/settings";
import { buildReportData, type ReportType } from "../business/reports";
import { renderReportEmail } from "./templates/report";
import { sendEmail } from "./client";

export type SendReportResult =
  | { ok: true; recipient: string; timestamp: string; type: ReportType }
  | {
      ok: false;
      reason: "no_recipient" | "not_configured" | "send_failed";
      error: string;
      recipient: string | null;
      timestamp: string;
      type: ReportType;
    };

/**
 * Builds and sends the report of the given type to the configured notification email.
 * Returns a discriminated result the API route can map to an appropriate HTTP status.
 */
export async function sendReport(type: ReportType, now: Date = new Date()): Promise<SendReportResult> {
  const timestamp = now.toISOString();
  const settings = await getSettings();
  const recipient = settings.notificationEmail;

  if (!recipient) {
    return { ok: false, reason: "no_recipient", error: "No notification email configured", recipient: null, timestamp, type };
  }

  const data = await buildReportData(type, recipient, now);
  const { subject, html } = renderReportEmail(data);
  const result = await sendEmail({ to: recipient, subject, html });

  if (result.ok) {
    return { ok: true, recipient, timestamp, type };
  }
  return { ok: false, reason: result.reason, error: result.error, recipient, timestamp, type };
}
