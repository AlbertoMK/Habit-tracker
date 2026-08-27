"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { ConfirmDialog } from "./ConfirmDialog";
import { deleteCategoryAction } from "@/lib/actions/categories";
import type { Category } from "@/lib/db/types";

export interface CategoryActionsProps {
  category: Category;
}

/**
 * Edit/delete actions for a category, available directly on its detail (requirement 8bis.2).
 * Deleting a category leaves its habits intact but uncategorized (requirement 1.5), which the
 * confirmation copy makes explicit.
 */
export function CategoryActions({ category }: CategoryActionsProps) {
  const router = useRouter();
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <div className="flex gap-sm">
      <Button variant="secondary" iconLeft="pencil" onClick={() => router.push(`/categoria/${category.id}/editar`)}>
        Editar
      </Button>
      <Button variant="danger" iconLeft="trash" onClick={() => setConfirmDelete(true)}>
        Eliminar
      </Button>

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Eliminar categoría"
        confirmLabel="Eliminar"
        danger
        onConfirm={async () => {
          const r = await deleteCategoryAction(category.id);
          if (r.ok) router.push("/objetivos");
          return r;
        }}
      >
        <Text color="secondary">
          Se eliminará «{category.name}». Sus hábitos <strong>no</strong> se borran: quedarán sin
          categoría.
        </Text>
      </ConfirmDialog>
    </div>
  );
}
