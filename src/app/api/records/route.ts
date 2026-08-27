/**
 * Read-only API route for habit records (requirement 8: parametrized reads). Useful for the
 * later-phase charts (heatmap / progress line) which fetch a habit's records over a date range.
 *
 * GET /api/records?habitId=<id>&from=YYYY-MM-DD&to=YYYY-MM-DD
 */
import { NextRequest, NextResponse } from "next/server";
import { ensureSchema } from "@/lib/db/client";
import { listRecords, type ListRecordsOptions } from "@/lib/db/repositories/records";
import { logger } from "@/lib/logger";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(request: NextRequest) {
  try {
    await ensureSchema();
    const params = request.nextUrl.searchParams;
    const options: ListRecordsOptions = {};

    const habitId = params.get("habitId");
    if (habitId) options.habitId = habitId;
    const from = params.get("from");
    if (from && ISO_DATE_RE.test(from)) options.from = from;
    const to = params.get("to");
    if (to && ISO_DATE_RE.test(to)) options.to = to;

    const records = await listRecords(options);
    return NextResponse.json({ records });
  } catch (error) {
    logger.error("api.records.get_failed", {
      error: error instanceof Error ? error.message : "unknown",
    });
    return NextResponse.json({ error: "No se pudieron obtener los registros" }, { status: 500 });
  }
}
