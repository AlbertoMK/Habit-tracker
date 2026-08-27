import Link from "next/link";
import { notFound } from "next/navigation";
import { Text } from "@/components/ui/Text";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { HabitCard } from "@/components/habit/HabitCard";
import { CategoryActions } from "@/components/habit/CategoryActions";
import { StreakBadge } from "@/components/habit/StreakBadge";
import { ProgressBar } from "@/components/habit/ProgressBar";
import { CombinedHeatmap, type CombinedHeatmapRowData } from "@/components/habit/CombinedHeatmap";
import { getCategoryDetail, getCategoryHeatmap, getCategoryAffinity } from "@/lib/server/data";
import { affinityPercent } from "@/lib/ui/status";
import type { IconId } from "@/lib/icons";

export const dynamic = "force-dynamic";

interface CategoryDetailPageProps {
  params: Promise<{ id: string }>;
}

/**
 * Category detail (requirement 7.5 / 5.1): the category identity plus every habit that belongs
 * to it, each with its full contextual actions, AND the category's own statistics — an aggregated
 * affinity figure, a per-habit heatmap (last 10 days) and each habit's current streak. Every
 * visualisation reuses the shared components/business modules and keeps each habit's own colour
 * (requirement 1.1). Edit/delete for the category live here too.
 */
export default async function CategoryDetailPage({ params }: CategoryDetailPageProps) {
  const { id } = await params;
  const detail = await getCategoryDetail(id);
  if (!detail) notFound();

  const { category, habits } = detail;
  const active = habits.filter((h) => h.habit.status === "active");
  const archived = habits.filter((h) => h.habit.status === "archived");

  // Category statistics (the helpers return empty/null safely when there are no active habits).
  const [heatmapRows, categoryAffinity] = await Promise.all([
    getCategoryHeatmap(id),
    getCategoryAffinity(id),
  ]);
  const affinityPct = affinityPercent(categoryAffinity);
  const combinedRows: CombinedHeatmapRowData[] = heatmapRows.map((row) => ({
    id: row.habit.id,
    title: row.habit.title,
    iconId: row.habit.iconId,
    color: row.habit.color,
    cells: row.cells,
  }));

  return (
    <div className="flex flex-col gap-lg">
      <Link href="/objetivos" className="flex items-center gap-xs text-text-secondary hover:text-text-primary">
        <Icon id="chevron-left" size={18} />
        <span className="text-sm font-medium">Objetivos</span>
      </Link>

      <div className="flex items-start gap-md">
        <span
          className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl"
          style={{
            background: `color-mix(in srgb, ${category.color} 18%, transparent)`,
            color: category.color,
          }}
        >
          <Icon id={category.iconId as IconId} size={34} />
        </span>
        <div className="min-w-0 flex-1">
          <Text variant="heading" truncate>
            {category.name}
          </Text>
          <Text variant="caption" color="secondary">
            {active.length} {active.length === 1 ? "hábito activo" : "hábitos activos"}
          </Text>
        </div>
        <CategoryActions category={category} />
      </div>

      {habits.length === 0 ? (
        <Card padding="lg" className="text-center">
          <Text variant="title" color="secondary">
            Sin hábitos en esta categoría
          </Text>
        </Card>
      ) : (
        <div className="grid gap-md md:grid-cols-2">
          {active.map((o) => (
            <HabitCard key={o.habit.id} overview={o} />
          ))}
        </div>
      )}

      {/* Category statistics (requirement 7.5): affinity + heatmap + per-habit streaks. */}
      {active.length > 0 && (
        <section className="flex flex-col gap-md">
          <Text variant="title">Estadísticas de la categoría</Text>

          {/* Aggregated affinity — average of the category's active habits. */}
          <Card padding="lg" className="flex flex-col gap-sm">
            <Text variant="caption" color="secondary">
              Afinidad de la categoría (últimos 14 días)
            </Text>
            {affinityPct === null ? (
              <Text variant="title" color="secondary">
                Sin datos suficientes todavía
              </Text>
            ) : (
              <>
                <Text variant="numeric-large" color="accent">
                  {affinityPct}%
                </Text>
                <ProgressBar percent={affinityPct} tone="accent" aria-label="Afinidad de la categoría" />
              </>
            )}
          </Card>

          {/* Heatmap — one row per active habit in the category, last 10 days, each own colour. */}
          <Card padding="lg" className="flex flex-col gap-md">
            <div className="flex flex-col gap-xs">
              <Text variant="title">Heatmap de la categoría</Text>
              <Text variant="caption" color="secondary">
                Últimos 10 días de los hábitos activos de esta categoría, de un vistazo.
              </Text>
            </div>
            <CombinedHeatmap rows={combinedRows} />
          </Card>

          {/* Current streak per active habit. */}
          <section className="flex flex-col gap-sm">
            <Text variant="title">Rachas actuales</Text>
            <div className="grid gap-md sm:grid-cols-2">
              {active.map((o) => (
                <Link key={o.habit.id} href={`/habito/${o.habit.id}`}>
                  <Card padding="md" interactive className="flex items-center justify-between">
                    <div className="flex min-w-0 items-center gap-sm">
                      <Icon id={o.habit.iconId as IconId} size={18} style={{ color: o.habit.color }} />
                      <Text variant="body" truncate>
                        {o.habit.title}
                      </Text>
                    </div>
                    <StreakBadge streak={o.streak} />
                  </Card>
                </Link>
              ))}
            </div>
          </section>
        </section>
      )}

      {archived.length > 0 && (
        <section className="mt-lg flex flex-col gap-md">
          <Text variant="title" color="secondary">
            Archivados ({archived.length})
          </Text>
          <div className="grid gap-md opacity-75 md:grid-cols-2">
            {archived.map((o) => (
              <HabitCard key={o.habit.id} overview={o} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
