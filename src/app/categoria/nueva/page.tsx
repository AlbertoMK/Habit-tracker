import { Text } from "@/components/ui/Text";
import { Card } from "@/components/ui/Card";
import { CategoryForm } from "@/components/habit/CategoryForm";

export const dynamic = "force-dynamic";

/** Category creation form (requirement 5.1). */
export default function NuevaCategoriaPage() {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-lg">
      <Text variant="heading">Nueva categoría</Text>
      <Card padding="lg">
        <CategoryForm />
      </Card>
    </div>
  );
}
