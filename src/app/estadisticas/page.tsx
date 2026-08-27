import Link from "next/link";
import { Text } from "@/components/ui/Text";
import { Card } from "@/components/ui/Card";
import { ProgressBar } from "@/components/habit/ProgressBar";
import { StreakBadge } from "@/components/habit/StreakBadge";
import { StatsCharts, type AffinityDatum } from "@/components/habit/StatsCharts";
import { AffinityHistoryChart } from "@/components/habit/AffinityHistoryChart";
import { CombinedHeatmap, type CombinedHeatmapRowData } from "@/components/habit/CombinedHeatmap";
import { WeeklySummary } from "@/components/habit/WeeklySummary";
import {
  HabitStatsExplorer,
  type HabitStatsEntry,
} from "@/components/habit/HabitStatsExplorer";
import {
  getStatsView,
  getCombinedHeatmap,
  getWeeklySummary,
  getHabitHeatmap,
  getHabitCompletionSeries,
  getGlobalAffinityHistory,
} from "@/lib/server/data";
import { affinityPercent } from "@/lib/ui/status";

export const dynamic = "force-dynamic";

/**
 * "Estadísticas" view (requirement 7.3). Global affinity (large, "at a glance"), per-habit
 * affinity and streaks, plus the historical visualisations: a combined heatmap of all active
 * habits (last 10 days), a per-habit heatmap + completion line chart (habit selector), and a
 * 7-day weekly summary. Every fulfillment figure comes from the centralized compliance module.
 */
export default async function EstadisticasPage() {
  const { globalAffinity, habits } = await getStatsView();
  const globalPct = affinityPercent(globalAffinity);
  const affinityHistory = await getGlobalAffinityHistory();

  const chartData: AffinityDatum[] = habits
    .map((h) => ({ name: h.habit.title, affinity: affinityPercent(h.affinity) }))
    .filter((d): d is AffinityDatum => d.affinity !== null);

  // Historical visualisations (computed on the fly from the compliance module).
  const [combined, weekly, explorerEntries] = await Promise.all([
    getCombinedHeatmap(),
    getWeeklySummary(),
    Promise.all(
      habits.map(async (h): Promise<HabitStatsEntry> => {
        const [heatmap, completion] = await Promise.all([
          getHabitHeatmap(h.habit.id),
          getHabitCompletionSeries(h.habit.id),
        ]);
        return { id: h.habit.id, title: h.habit.title, color: h.habit.color, heatmap, completion };
      }),
    ),
  ]);

  const combinedRows: CombinedHeatmapRowData[] = combined.map((row) => ({
    id: row.habit.id,
    title: row.habit.title,
    iconId: row.habit.iconId,
    color: row.habit.color,
    cells: row.cells,
  }));

  return (
    <div className="flex flex-col gap-lg">
      <Text variant="heading">Estadísticas</Text>

      {/* Global affinity — the dominant figure. */}
      <Card padding="lg" accented className="flex flex-col gap-sm">
        <Text variant="caption" color="secondary">
          Afinidad global (últimos 14 días)
        </Text>
        {globalPct === null ? (
          <Text variant="title" color="secondary">
            Sin datos suficientes todavía
          </Text>
        ) : (
          <>
            <Text variant="display" color="accent">
              {globalPct}%
            </Text>
            <ProgressBar percent={globalPct} tone="accent" aria-label="Afinidad global" />
          </>
        )}
      </Card>

      {/* Historical evolution of global affinity — grows as daily snapshots accumulate. */}
      <Card padding="lg" className="flex flex-col gap-md">
        <div className="flex flex-col gap-xs">
          <Text variant="title">Evolución de la afinidad global</Text>
          <Text variant="caption" color="secondary">
            Cómo ha cambiado tu afinidad global día a día. Se registra a diario desde ahora, así
            que el histórico irá creciendo con el tiempo.
          </Text>
        </div>
        <AffinityHistoryChart data={affinityHistory} />
      </Card>

      <StatsCharts data={chartData} />

      {/* Combined heatmap — all active habits, last 10 days. */}
      <Card padding="lg" className="flex flex-col gap-md">
        <div className="flex flex-col gap-xs">
          <Text variant="title">Heatmap combinado</Text>
          <Text variant="caption" color="secondary">
            Últimos 10 días de todos tus hábitos activos, de un vistazo.
          </Text>
        </div>
        <CombinedHeatmap rows={combinedRows} />
      </Card>

      {/* Per-habit heatmap + completion line chart, with a habit selector. */}
      <HabitStatsExplorer habits={explorerEntries} />

      {/* Weekly summary — last 7 days, aggregated across all habits. */}
      <Card padding="lg" className="flex flex-col gap-md">
        <div className="flex flex-col gap-xs">
          <Text variant="title">Resumen semanal</Text>
          <Text variant="caption" color="secondary">
            Porcentaje de tareas planificadas completadas en cada uno de los últimos 7 días.
          </Text>
        </div>
        <WeeklySummary data={weekly} />
      </Card>

      {/* Streaks per habit */}
      <section className="flex flex-col gap-sm">
        <Text variant="title">Rachas por hábito</Text>
        {habits.length === 0 ? (
          <Text variant="body" color="secondary">
            No hay hábitos activos.
          </Text>
        ) : (
          <div className="grid gap-md sm:grid-cols-2">
            {habits.map((h) => (
              <Link key={h.habit.id} href={`/habito/${h.habit.id}`}>
                <Card padding="md" interactive className="flex items-center justify-between">
                  <Text variant="body" truncate>
                    {h.habit.title}
                  </Text>
                  <StreakBadge streak={h.streak} />
                </Card>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
