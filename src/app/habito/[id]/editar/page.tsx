import { notFound } from "next/navigation";
import { Text } from "@/components/ui/Text";
import { Card } from "@/components/ui/Card";
import { HabitForm } from "@/components/habit/HabitForm";
import { getCategories } from "@/lib/server/data";
import { getHabitById } from "@/lib/db/repositories/habits";
import { ensureSchema } from "@/lib/db/client";

export const dynamic = "force-dynamic";

interface EditHabitPageProps {
  params: Promise<{ id: string }>;
}

/** Habit edit form (requirement 7.4 / 1.5). Reuses the shared {@link HabitForm}. */
export default async function EditarHabitoPage({ params }: EditHabitPageProps) {
  const { id } = await params;
  await ensureSchema();
  const [habit, categories] = await Promise.all([getHabitById(id), getCategories()]);
  if (!habit) notFound();

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-lg">
      <Text variant="heading">Editar hábito</Text>
      <Card padding="lg">
        <HabitForm categories={categories} habit={habit} />
      </Card>
    </div>
  );
}
