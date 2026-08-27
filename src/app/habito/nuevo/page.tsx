import { Text } from "@/components/ui/Text";
import { Card } from "@/components/ui/Card";
import { HabitForm } from "@/components/habit/HabitForm";
import { getCategories } from "@/lib/server/data";

export const dynamic = "force-dynamic";

/** Habit creation form (requirement 7.4). */
export default async function NuevoHabitoPage() {
  const categories = await getCategories();
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-lg">
      <Text variant="heading">Nuevo hábito</Text>
      <Card padding="lg">
        <HabitForm categories={categories} />
      </Card>
    </div>
  );
}
