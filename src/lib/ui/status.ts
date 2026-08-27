/**
 * Presentation helpers that translate the compliance module's {@link HabitPeriodStatus}
 * (the single source of truth, requirement 1.4) into UI tokens: badge tone, label and a
 * human progress string. Kept in the UI layer (not `business/`) since it is purely about
 * display and carries no fulfillment logic of its own.
 */
import type { BadgeTone } from "@/components/ui/Badge";
import type { IconId } from "@/lib/icons";
import type { HabitPeriodStatus } from "@/lib/business/compliance";
import type { Habit, RecurrencePeriod } from "@/lib/db/types";

export interface StatusDisplay {
  tone: BadgeTone;
  label: string;
  icon: IconId;
}

const PERIOD_LABELS: Record<RecurrencePeriod, string> = {
  day: "hoy",
  week: "esta semana",
  month: "este mes",
};

export function periodLabel(period: RecurrencePeriod): string {
  return PERIOD_LABELS[period];
}

/**
 * Maps a period status to a badge. Fulfilled → success; in-progress but on track → accent;
 * a closed, unmet period → danger (needs attention, requirement 8bis.5). An in-progress,
 * not-yet-started period is neutral.
 */
export function statusDisplay(status: HabitPeriodStatus | null): StatusDisplay {
  if (!status) return { tone: "neutral", label: "Sin datos", icon: "close" };
  if (status.fulfilled) return { tone: "success", label: "Cumplido", icon: "check" };
  if (status.isClosed) return { tone: "danger", label: "No cumplido", icon: "close" };
  if (status.progressRatio > 0) return { tone: "accent", label: "En progreso", icon: "fire" };
  return { tone: "neutral", label: "Pendiente", icon: "plus" };
}

/** Compact "X/Y" progress text for a period (occurrences or accumulated value). */
export function progressText(status: HabitPeriodStatus | null): string {
  if (!status) return "";
  if (status.mode === "accumulated") {
    const value = Math.round(status.accumulatedValue * 100) / 100;
    return `${value}/${status.targetTimes}`;
  }
  return `${status.meetingCount}/${status.targetTimes}`;
}

/** Progress as a 0–100 integer percentage for bars/rings. */
export function progressPercent(status: HabitPeriodStatus | null): number {
  if (!status) return 0;
  return Math.round(clamp01(status.progressRatio) * 100);
}

function clamp01(n: number): number {
  if (Number.isNaN(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

/** A short human description of the habit's recurrence, e.g. "3× por semana". */
export function recurrenceText(habit: Pick<Habit, "recurrenceTimes" | "recurrencePeriod">): string {
  const periodWord: Record<RecurrencePeriod, string> = {
    day: "día",
    week: "semana",
    month: "mes",
  };
  return `${habit.recurrenceTimes}× por ${periodWord[habit.recurrencePeriod]}`;
}

/** Affinity as a 0–100 integer, or null when there is nothing evaluable. */
export function affinityPercent(affinity: number | null): number | null {
  if (affinity === null) return null;
  return Math.round(clamp01(affinity) * 100);
}
