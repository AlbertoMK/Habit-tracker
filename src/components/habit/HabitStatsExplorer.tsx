"use client";

import { useState } from "react";
import { Card } from "@/components/ui/Card";
import { Text } from "@/components/ui/Text";
import { HabitHeatmap } from "./HabitHeatmap";
import { CompletionLineChart } from "./CompletionLineChart";
import type { HeatmapDayCell } from "@/lib/business/heatmap";
import type { CompletionPointDatum } from "./CompletionLineChart";

/** Per-habit data precomputed on the server for the explorer. */
export interface HabitStatsEntry {
  id: string;
  title: string;
  color: string;
  heatmap: HeatmapDayCell[];
  completion: CompletionPointDatum[];
}

export interface HabitStatsExplorerProps {
  habits: HabitStatsEntry[];
}

/**
 * Interactive explorer for the per-habit visualisations on the Estadísticas view: a habit
 * selector that drives both the individual heatmap (requirement 7.1) and the completion line
 * chart (requirement 7). Data for every habit is precomputed server-side; switching is instant
 * and needs no round-trip.
 */
export function HabitStatsExplorer({ habits }: HabitStatsExplorerProps) {
  const [selectedId, setSelectedId] = useState<string>(habits[0]?.id ?? "");

  if (habits.length === 0) {
    return (
      <Card padding="lg" className="text-center">
        <Text variant="title" color="secondary">
          No hay hábitos activos
        </Text>
        <Text variant="caption" color="secondary" className="mt-sm">
          Crea un hábito para ver su heatmap y su evolución de completitud.
        </Text>
      </Card>
    );
  }

  const selected = habits.find((h) => h.id === selectedId) ?? habits[0];

  return (
    <Card padding="lg" className="flex flex-col gap-md">
      <div className="flex flex-wrap items-center justify-between gap-sm">
        <Text variant="title">Detalle por hábito</Text>
        <label className="flex items-center gap-sm">
          <span className="text-sm font-medium text-text-secondary">Hábito</span>
          <select
            value={selected.id}
            onChange={(e) => setSelectedId(e.target.value)}
            className="rounded-md border border-border bg-surface-elevated px-sm py-xs text-sm text-text-primary"
          >
            {habits.map((h) => (
              <option key={h.id} value={h.id}>
                {h.title}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex flex-col gap-sm">
        <Text variant="caption" color="secondary">
          Historial reciente (últimas ~8 semanas)
        </Text>
        <HabitHeatmap color={selected.color} cells={selected.heatmap} />
      </div>

      <div className="flex flex-col gap-sm">
        <Text variant="caption" color="secondary">
          Evolución de completitud (periodos cerrados)
        </Text>
        <CompletionLineChart color={selected.color} data={selected.completion} />
      </div>
    </Card>
  );
}
