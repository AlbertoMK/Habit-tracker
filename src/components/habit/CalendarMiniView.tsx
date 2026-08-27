"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  addMonths,
  addWeeks,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { es } from "date-fns/locale";
import { Card } from "@/components/ui/Card";
import { Text } from "@/components/ui/Text";
import { Icon } from "@/components/ui/Icon";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";

export interface CalendarMiniViewProps {
  /** Currently selected day (ISO YYYY-MM-DD). */
  selectedISO: string;
  /** ISO dates that have at least one planned task (rendered as a dot). */
  markedDates: string[];
}

const WEEK_OPTS = { weekStartsOn: 1 } as const;

function toISO(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

/**
 * Navigable mini-calendar for the "Hoy" view (requirement 7.1): switch between week and month,
 * page through periods, and jump to any day to inspect its planned tasks. Days with planned
 * tasks show a dot; the selected day and today are highlighted. Selecting a day updates the
 * page via the `?date=` query param so the server re-renders that day's tasks.
 */
export function CalendarMiniView({ selectedISO, markedDates }: CalendarMiniViewProps) {
  const router = useRouter();
  const [mode, setMode] = useState<"week" | "month">("week");
  const selected = new Date(`${selectedISO}T00:00:00`);
  const today = new Date();
  const marked = new Set(markedDates);

  const gridStart =
    mode === "month"
      ? startOfWeek(startOfMonth(selected), WEEK_OPTS)
      : startOfWeek(selected, WEEK_OPTS);
  const gridEnd =
    mode === "month" ? endOfWeek(endOfMonth(selected), WEEK_OPTS) : endOfWeek(selected, WEEK_OPTS);
  const days = eachDayOfInterval({ start: gridStart, end: gridEnd });

  function navigateTo(date: Date) {
    router.push(`/hoy?date=${toISO(date)}`);
  }

  function page(delta: number) {
    navigateTo(mode === "month" ? addMonths(selected, delta) : addWeeks(selected, delta));
  }

  return (
    <Card padding="md" className="flex flex-col gap-md">
      <div className="flex items-center justify-between gap-sm">
        <Text variant="title" className="capitalize">
          {format(selected, mode === "month" ? "MMMM yyyy" : "'Semana del' d MMM", { locale: es })}
        </Text>
        <div className="flex items-center gap-xs">
          <button
            type="button"
            aria-label="Anterior"
            onClick={() => page(-1)}
            className="rounded-full p-xs text-text-secondary hover:bg-surface-sunken hover:text-text-primary"
          >
            <Icon id="chevron-left" size={20} />
          </button>
          <button
            type="button"
            aria-label="Siguiente"
            onClick={() => page(1)}
            className="rounded-full p-xs text-text-secondary hover:bg-surface-sunken hover:text-text-primary"
          >
            <Icon id="chevron-right" size={20} />
          </button>
        </div>
      </div>

      <div className="flex gap-xs">
        <Button
          type="button"
          size="sm"
          variant={mode === "week" ? "primary" : "ghost"}
          onClick={() => setMode("week")}
        >
          Semana
        </Button>
        <Button
          type="button"
          size="sm"
          variant={mode === "month" ? "primary" : "ghost"}
          onClick={() => setMode("month")}
        >
          Mes
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => navigateTo(today)}>
          Hoy
        </Button>
      </div>

      <div className="grid grid-cols-7 gap-xs text-center">
        {["L", "M", "X", "J", "V", "S", "D"].map((d, i) => (
          <Text key={i} variant="caption" color="secondary">
            {d}
          </Text>
        ))}
        {days.map((day) => {
          const iso = toISO(day);
          const isSelected = isSameDay(day, selected);
          const isToday = isSameDay(day, today);
          const outside = mode === "month" && !isSameMonth(day, selected);
          const hasTasks = marked.has(iso);
          return (
            <button
              key={iso}
              type="button"
              onClick={() => navigateTo(day)}
              aria-label={format(day, "d 'de' MMMM", { locale: es })}
              aria-current={isSelected ? "date" : undefined}
              className={cn(
                "relative flex aspect-square items-center justify-center rounded-lg text-sm transition-colors",
                isSelected
                  ? "bg-accent text-text-on-accent font-bold"
                  : "hover:bg-surface-sunken text-text-primary",
                outside && "opacity-35",
                !isSelected && isToday && "ring-2 ring-accent",
              )}
            >
              {format(day, "d")}
              {hasTasks && !isSelected && (
                <span className="absolute bottom-1 h-1 w-1 rounded-full bg-accent" aria-hidden />
              )}
            </button>
          );
        })}
      </div>
    </Card>
  );
}
