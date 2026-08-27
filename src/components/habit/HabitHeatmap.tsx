"use client";

import { getISODay } from "date-fns";
import { HeatmapCell, type HeatmapCellSize } from "./HeatmapCell";
import type { HeatmapDayCell } from "@/lib/business/heatmap";
import { formatLongDate } from "@/lib/ui/dates";

/** Cell footprint per size (kept in sync with HeatmapCell's own SIZE_PX). */
const CELL_PX: Record<HeatmapCellSize, number> = { sm: 16, md: 24 };
/** Gap between cells in the grid, in px. */
const GAP_PX = 3;

export interface HabitHeatmapProps {
  /** The habit's accent colour (hex). */
  color: string;
  /** Resolved, compliance-aware day cells (ascending by date). */
  cells: HeatmapDayCell[];
  /** Cell size. @default "md" */
  size?: HeatmapCellSize;
}

/**
 * A GitHub-contributions-style heatmap for a single habit: 7 weekday rows (Mon→Sun) laid out in
 * week columns, one {@link HeatmapCell} per day. Horizontally scrollable on narrow screens so the
 * cells never shrink or degrade (requirement 9.4). Purely presentational — all state/intensity/
 * border decisions come pre-computed from the compliance layer.
 */
export function HabitHeatmap({ color, cells, size = "md" }: HabitHeatmapProps) {
  if (cells.length === 0) {
    return null;
  }

  const px = CELL_PX[size];
  // Empty leading cells so the first day lands on its correct weekday row (Mon=1..Sun=7).
  const firstWeekday = getISODay(new Date(`${cells[0].dateISO}T00:00:00`));
  const leadingSpacers = firstWeekday - 1;

  return (
    <div className="overflow-x-auto pb-xs">
      <div
        className="grid w-max grid-flow-col"
        style={{
          gridTemplateRows: `repeat(7, ${px}px)`,
          gap: GAP_PX,
        }}
      >
        {Array.from({ length: leadingSpacers }).map((_, i) => (
          <span key={`spacer-${i}`} aria-hidden style={{ width: px, height: px }} />
        ))}
        {cells.map((cell) => (
          <HeatmapCell
            key={cell.dateISO}
            state={cell.state}
            color={color}
            periodClosed={cell.periodClosed}
            intensity={cell.intensity}
            size={size}
            dateLabel={formatLongDate(cell.dateISO)}
          />
        ))}
      </div>
    </div>
  );
}
