import Link from "next/link";
import { Text } from "@/components/ui/Text";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { HabitCard } from "@/components/habit/HabitCard";
import { getObjectivesView } from "@/lib/server/data";

export const dynamic = "force-dynamic";

/**
 * "Objetivos" view (requirement 7.2): every active habit with its period status/progress, and a
 * clearly separated "Archivados" section (requirement 1.5). Entry point for creating a habit;
 * each card exposes navigation to the detail AND the in-place contextual actions (8bis.2).
 */
export default async function ObjetivosPage() {
  const { active, archived } = await getObjectivesView();

  return (
    <div className="flex flex-col gap-lg">
      <div className="flex flex-wrap items-end justify-between gap-md">
        <div>
          <Text variant="heading">Objetivos</Text>
          <Text variant="body" color="secondary">
            {active.length} {active.length === 1 ? "hábito activo" : "hábitos activos"}
          </Text>
        </div>
        <div className="flex gap-sm">
          <Link href="/categoria/nueva">
            <Button variant="secondary" iconLeft="plus">
              Nueva categoría
            </Button>
          </Link>
          <Link href="/habito/nuevo">
            <Button variant="primary" iconLeft="plus">
              Nuevo hábito
            </Button>
          </Link>
        </div>
      </div>

      {active.length === 0 ? (
        <Card padding="lg" className="text-center">
          <Text variant="title">Aún no tienes hábitos</Text>
          <Text variant="body" color="secondary" className="mt-sm">
            Crea tu primer hábito para empezar a construir tus rachas.
          </Text>
          <Link href="/habito/nuevo" className="mt-md inline-block">
            <Button variant="primary" iconLeft="plus">
              Crear hábito
            </Button>
          </Link>
        </Card>
      ) : (
        <div className="grid gap-md md:grid-cols-2">
          {active.map((o) => (
            <HabitCard key={o.habit.id} overview={o} />
          ))}
        </div>
      )}

      {archived.length > 0 && (
        <section className="mt-xl flex flex-col gap-md">
          <div className="flex items-center gap-sm">
            <Text variant="title" color="secondary">
              Archivados
            </Text>
            <Text variant="caption" color="secondary">
              ({archived.length})
            </Text>
          </div>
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
