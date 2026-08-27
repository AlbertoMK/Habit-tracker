/**
 * Human date formatting for the UI, in Spanish. Centralized so every view formats dates the
 * same way. Dates are ISO `YYYY-MM-DD` strings (natural-period-local) parsed at local midnight.
 */
import { format } from "date-fns";
import { es } from "date-fns/locale";

function parseLocal(iso: string): Date {
  return new Date(`${iso}T00:00:00`);
}

/** e.g. "27 de agosto". */
export function formatLongDate(iso: string): string {
  return format(parseLocal(iso), "d 'de' MMMM", { locale: es });
}

/** e.g. "jueves, 27 de agosto de 2026". */
export function formatFullDate(iso: string): string {
  return format(parseLocal(iso), "EEEE, d 'de' MMMM 'de' yyyy", { locale: es });
}

/** e.g. "ago 2026". */
export function formatMonthYear(date: Date): string {
  return format(date, "MMMM yyyy", { locale: es });
}

/** Weekday short label for a Date, e.g. "lun". */
export function formatWeekdayShort(date: Date): string {
  return format(date, "EEEEE", { locale: es });
}

/** Day-of-month number as a string. */
export function formatDayNumber(date: Date): string {
  return format(date, "d", { locale: es });
}

/**
 * Compact X-axis label for a closed period, given its start ISO date and recurrence:
 *  - day   → "27/8"
 *  - week  → "27/8" (week start)
 *  - month → "ago" (short month name)
 */
export function formatPeriodAxisLabel(period: "day" | "week" | "month", startISO: string): string {
  const date = parseLocal(startISO);
  if (period === "month") return format(date, "MMM", { locale: es });
  return format(date, "d/M", { locale: es });
}

/** Short weekday + day label for a daily axis, e.g. "jue 27". */
export function formatWeekdayAxisLabel(iso: string): string {
  return format(parseLocal(iso), "EEE d", { locale: es });
}
