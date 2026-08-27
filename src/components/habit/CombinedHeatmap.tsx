"use client";

import Link from "next/link";
import { HeatmapCell } from "./HeatmapCell";
import { Icon } from "@/components/ui/Icon";
import { Text } from "@/components/ui/Text";
import type { HeatmapDayCell } from "@/lib/business/heatmap";
import type { IconId } from "@/lib/icons";
import { formatLongDate } from "@/lib/ui/dates";

/** One habit's row in the combined heatmap. */
export interface CombinedHeatmapRowData {
  id: string;
  title: string;
  iconId: string;
  color: string;
  cells: HeatmapDayCell[];
}

export interface CombinedHeatmapProps {
  rows: CombinedHeatmapRowData[];
}

/**
 * Combined heatmap (requirement 3 / 7): one row per active habit, the last 10 days as columns,
 * so the whole roster can be compared at a glance. Uses the dense `sm` cell and scrolls
 * horizontally on narrow screens rather than shrinking (requirement 9.4). Each cell reuses the
 * shared {@link HeatmapCell} with the habit's own colour. Day dates are available per-cell via
 * the native tooltip (`dateLabel`) rather than a column header, since a "d/M" label doesn't fit
 * within the compact `sm` cell width and would overlap its neighbours.
 */
export function CombinedHeatmap({ rows }: CombinedHeatmapProps) {
  if (rows.length === 0) {
    return (
      <Text variant="body" color="secondary">
        No hay hábitos activos que mostrar.
      </Text>
    );
  }

  return (
    <div className="overflow-x-auto">
      <div className="flex w-max min-w-full flex-col gap-xs">
        {rows.map((row) => (
          <div key={row.id} className="flex items-center gap-sm">
            <Link
              href={`/habito/${row.id}`}
              className="flex w-28 shrink-0 items-center gap-xs sm:w-36"
            >
              <Icon id={row.iconId as IconId} size={16} style={{ color: row.color }} />
              <Text variant="caption" truncate>
                {row.title}
              </Text>
            </Link>
            <div className="flex gap-[3px]">
              {row.cells.map((cell) => (
                <HeatmapCell
                  key={cell.dateISO}
                  state={cell.state}
                  color={row.color}
                  periodClosed={cell.periodClosed}
                  intensity={cell.intensity}
                  size="sm"
                  dateLabel={formatLongDate(cell.dateISO)}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
