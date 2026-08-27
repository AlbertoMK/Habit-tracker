import Link from "next/link";
import { Text } from "@/components/ui/Text";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { HabitCard } from "@/components/habit/HabitCard";
import { CalendarMiniView } from "@/components/habit/CalendarMiniView";
import { getTasksForDate, getTaskDatesInRange, resolveDate } from "@/lib/server/data";
import { getPeriodBounds, toISODate } from "@/lib/business/periods";
import { formatFullDate } from "@/lib/ui/dates";

export const dynamic = "force-dynamic";

interface HoyPageProps {
  searchParams: Promise<{ date?: string }>;
}

/**
 * "Hoy" view (requirement 7.1): the day's planned tasks with their completion sliders, plus a
 * navigable mini-calendar to inspect other days. Every task card carries the full contextual
 * actions menu (requirement 8bis.2). This is also the app root (see app/page.tsx).
 */
export default async function HoyPage({ searchParams }: HoyPageProps) {
  const { date } = await searchParams;
  const selected = resolveDate(date);
  const selectedISO = toISODate(selected);
  const now = new Date();

  const tasks = await getTasksForDate(selected, now);

  const monthBounds = getPeriodBounds("month", selected);
  const markedDates = await getTaskDatesInRange(monthBounds.startISO, monthBounds.endISO);

  const pending = tasks.filter((t) => t.task.status === "pending");
  const done = tasks.filter((t) => t.task.status !== "pending");

  return (
    <div className="flex flex-col gap-lg">
      <div className="flex flex-wrap items-end justify-between gap-md">
        <div>
          <Text variant="heading">Hoy</Text>
          <Text variant="body" color="secondary" className="capitalize">
            {formatFullDate(selectedISO)}
          </Text>
        </div>
        <Link href="/habito/nuevo">
          <Button variant="primary" iconLeft="plus">
            Nuevo hábito
          </Button>
        </Link>
      </div>

      <div className="grid gap-lg lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex flex-col gap-md lg:order-1">
          {tasks.length === 0 ? (
            <Card padding="lg" className="text-center">
              <Text variant="title">No hay tareas para este día</Text>
              <Text variant="body" color="secondary" className="mt-sm">
                Crea un hábito o navega a otro día en el calendario.
              </Text>
            </Card>
          ) : (
            <>
              {pending.map((t) => (
                <HabitCard
                  key={t.task.id}
                  overview={{ habit: t.habit, category: t.category, status: t.status, streak: t.streak }}
                  task={t.task}
                  dateISO={selectedISO}
                />
              ))}
              {done.length > 0 && (
                <>
                  <Text variant="caption" color="secondary" className="mt-sm">
                    Resueltas ({done.length})
                  </Text>
                  {done.map((t) => (
                    <HabitCard
                      key={t.task.id}
                      overview={{ habit: t.habit, category: t.category, status: t.status, streak: t.streak }}
                      task={t.task}
                      dateISO={selectedISO}
                    />
                  ))}
                </>
              )}
            </>
          )}
        </div>

        <div className="lg:order-2">
          <CalendarMiniView selectedISO={selectedISO} markedDates={markedDates} />
        </div>
      </div>
    </div>
  );
}
