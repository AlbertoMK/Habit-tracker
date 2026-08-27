import Link from "next/link";
import { notFound } from "next/navigation";
import { Text } from "@/components/ui/Text";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { Badge } from "@/components/ui/Badge";
import { HabitActionsMenu } from "@/components/habit/HabitActionsMenu";
import { HabitStatusBadge } from "@/components/habit/HabitStatusBadge";
import { StreakBadge } from "@/components/habit/StreakBadge";
import { ProgressBar } from "@/components/habit/ProgressBar";
import { HabitHeatmap } from "@/components/habit/HabitHeatmap";
import { CompletionLineChart } from "@/components/habit/CompletionLineChart";
import { RecordRow } from "@/components/habit/RecordRow";
import { getHabitDetail, getHabitHeatmap, getHabitCompletionSeries } from "@/lib/server/data";
import { affinityPercent, periodLabel, progressPercent, progressText, recurrenceText } from "@/lib/ui/status";
import type { IconId } from "@/lib/icons";

export const dynamic = "force-dynamic";

interface HabitDetailPageProps {
  params: Promise<{ id: string }>;
}

/**
 * Habit detail (requirement 7.5): identity, its own statistics (streak, affinity, current
 * period progress) and the edit/archive/delete actions. Advanced per-habit charts (heatmap,
 * completion line) are a LATER phase — a clearly-labelled placeholder marks where they go.
 */
export default async function HabitDetailPage({ params }: HabitDetailPageProps) {
  const { id } = await params;
  const detail = await getHabitDetail(id);
  if (!detail) notFound();

  const { habit, category, status, streak, affinity, records } = detail;
  const affinityPct = affinityPercent(affinity);
  const recentRecords = [...records].reverse().slice(0, 8);

  const [heatmapCells, completionSeries] = await Promise.all([
    getHabitHeatmap(id),
    getHabitCompletionSeries(id),
  ]);

  return (
    <div className="flex flex-col gap-lg">
      <Link href="/objetivos" className="flex items-center gap-xs text-text-secondary hover:text-text-primary">
        <Icon id="chevron-left" size={18} />
        <span className="text-sm font-medium">Objetivos</span>
      </Link>

      {habit.status === "archived" && (
        <Badge tone="warning" icon="archive">
          Hábito archivado — solo consulta histórica
        </Badge>
      )}

      <div className="flex items-start gap-md">
        <span
          className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl"
          style={{
            background: `color-mix(in srgb, ${habit.color} 32%, var(--surface-elevated))`,
            color: `color-mix(in srgb, ${habit.color} 55%, var(--text-primary))`,
            boxShadow: `inset 0 0 0 2px color-mix(in srgb, ${habit.color} 55%, transparent)`,
          }}
        >
          <Icon id={habit.iconId as IconId} size={34} />
        </span>
        <div className="min-w-0 flex-1">
          <Text variant="heading" truncate>
            {habit.title}
          </Text>
          <div className="mt-xs flex flex-wrap items-center gap-sm">
            <Text variant="caption" color="secondary">
              {recurrenceText(habit)}
            </Text>
            {category && (
              <Link href={`/categoria/${category.id}`}>
                <Badge tone="neutral" icon={category.iconId as IconId}>
                  {category.name}
                </Badge>
              </Link>
            )}
          </div>
        </div>
        <HabitActionsMenu habit={habit} />
      </div>

      {habit.quote && (
        <Text variant="body" color="secondary" className="italic">
          “{habit.quote}”
        </Text>
      )}

      {/* Stats */}
      <div className="grid gap-md sm:grid-cols-3">
        <Card padding="lg" className="flex flex-col items-center gap-xs">
          <Text variant="caption" color="secondary">
            Racha
          </Text>
          <StreakBadge streak={streak} large />
        </Card>
        <Card padding="lg" className="flex flex-col gap-sm">
          <Text variant="caption" color="secondary">
            Afinidad (14 días)
          </Text>
          {affinityPct === null ? (
            <Text variant="title" color="secondary">
              —
            </Text>
          ) : (
            <>
              <Text variant="numeric-large" color="accent">
                {affinityPct}%
              </Text>
              <ProgressBar percent={affinityPct} tone="accent" aria-label="Afinidad del hábito" />
            </>
          )}
        </Card>
        <Card padding="lg" className="flex flex-col gap-sm">
          <Text variant="caption" color="secondary">
            {`Progreso ${periodLabel(habit.recurrencePeriod)}`}
          </Text>
          <HabitStatusBadge status={status} />
          <ProgressBar
            percent={progressPercent(status)}
            tone={status?.fulfilled ? "success" : status?.isClosed ? "danger" : "accent"}
            aria-label="Progreso del periodo"
          />
          <Text variant="caption" color="secondary">
            {progressText(status)}
          </Text>
        </Card>
      </div>

      {/* History: heatmap + completion evolution (requirement 7.1 / 7). */}
      <Card padding="lg" className="flex flex-col gap-sm">
        <Text variant="title">Historial reciente</Text>
        <HabitHeatmap color={habit.color} cells={heatmapCells} />
      </Card>

      <Card padding="lg" className="flex flex-col gap-sm">
        <Text variant="title">Evolución de completitud</Text>
        <Text variant="caption" color="secondary">
          Ratio de cumplimiento en los últimos periodos cerrados.
        </Text>
        <CompletionLineChart color={habit.color} data={completionSeries} />
      </Card>

      {/* Recent records */}
      <section className="flex flex-col gap-sm">
        <Text variant="title">Registros recientes</Text>
        {recentRecords.length === 0 ? (
          <Text variant="body" color="secondary">
            Todavía no hay registros para este hábito.
          </Text>
        ) : (
          <div className="flex flex-col gap-xs">
            {recentRecords.map((r) => (
              <RecordRow key={r.id} record={r} habit={habit} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
