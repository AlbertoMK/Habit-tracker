/**
 * POST /api/reports/monthly — generates and emails the monthly report (requirement 4.3).
 *
 * Triggered by an external OS cron job (no internal scheduler). No authentication: access is
 * protected by the private-network/VPN deployment. Compares the current month vs. the previous.
 */
import { handleReportRequest } from "@/lib/email/report-route";

export async function POST() {
  return handleReportRequest("monthly");
}
