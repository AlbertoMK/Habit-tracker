import { notFound } from "next/navigation";
import { Text } from "@/components/ui/Text";
import { Card } from "@/components/ui/Card";
import { CategoryForm } from "@/components/habit/CategoryForm";
import { getCategoryById } from "@/lib/db/repositories/categories";
import { ensureSchema } from "@/lib/db/client";

export const dynamic = "force-dynamic";

interface EditCategoryPageProps {
  params: Promise<{ id: string }>;
}

/** Category edit form (requirement 5.1). */
export default async function EditarCategoriaPage({ params }: EditCategoryPageProps) {
  const { id } = await params;
  await ensureSchema();
  const category = await getCategoryById(id);
  if (!category) notFound();

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-lg">
      <Text variant="heading">Editar categoría</Text>
      <Card padding="lg">
        <CategoryForm category={category} onSavedHref={`/categoria/${category.id}`} />
      </Card>
    </div>
  );
}
