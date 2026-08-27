/**
 * Read-only API route for habits (requirement 8: parametrized reads complement the Server
 * Actions). All DB access happens here on the server. No auth — protection is delegated to the
 * private-network/VPN deployment (requirement 4.3 / 9.6).
 *
 * GET /api/habits?status=active|archived&categoryId=<id|null>
 */
import { NextRequest, NextResponse } from "next/server";
import { ensureSchema } from "@/lib/db/client";
import { listHabits, type ListHabitsOptions } from "@/lib/db/repositories/habits";
import { HABIT_STATUSES } from "@/lib/db/types";
import { logger } from "@/lib/logger";

export async function GET(request: NextRequest) {
  try {
    await ensureSchema();
    const params = request.nextUrl.searchParams;
    const options: ListHabitsOptions = {};

    const status = params.get("status");
    if (status && (HABIT_STATUSES as readonly string[]).includes(status)) {
      options.status = status as ListHabitsOptions["status"];
    }
    const categoryId = params.get("categoryId");
    if (categoryId !== null) {
      options.categoryId = categoryId === "null" ? null : categoryId;
    }

    const habits = await listHabits(options);
    return NextResponse.json({ habits });
  } catch (error) {
    logger.error("api.habits.get_failed", {
      error: error instanceof Error ? error.message : "unknown",
    });
    return NextResponse.json({ error: "No se pudieron obtener los hábitos" }, { status: 500 });
  }
}
