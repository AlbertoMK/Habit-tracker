/**
 * POST /api/reports/daily — generates and emails the daily report (requirement 4.3).
 *
 * Triggered by an external OS cron job (no internal scheduler). No authentication: access is
 * protected by the private-network/VPN deployment. Compares the last 5 days.
 */
import { handleReportRequest } from "@/lib/email/report-route";

export async function POST() {
  return handleReportRequest("daily");
}
