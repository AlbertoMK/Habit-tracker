/**
 * POST /api/reports/weekly — generates and emails the weekly report (requirement 4.3).
 *
 * Triggered by an external OS cron job (no internal scheduler). No authentication: access is
 * protected by the private-network/VPN deployment. Compares the current week vs. the previous.
 */
import { handleReportRequest } from "@/lib/email/report-route";

export async function POST() {
  return handleReportRequest("weekly");
}
