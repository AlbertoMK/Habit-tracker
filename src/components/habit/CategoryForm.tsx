"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { ColorPicker } from "@/components/ui/ColorPicker";
import { Field, TextInput } from "./fields";
import { IconPicker } from "./IconPicker";
import { DEFAULT_HABIT_COLOR, PASTEL_PALETTE } from "@/lib/design/palette";
import { createCategoryAction, updateCategoryAction } from "@/lib/actions/categories";
import { IDLE_FORM_STATE } from "@/lib/actions/types";
import type { Category } from "@/lib/db/types";
import type { IconId } from "@/lib/icons";

export interface CategoryFormProps {
  /** Existing category to edit; omit to create. */
  category?: Category;
  /** Where to go after a successful save. @default "/objetivos" */
  onSavedHref?: string;
}

const DEFAULT_COLOR = DEFAULT_HABIT_COLOR;

/**
 * Shared create/edit form for categories (requirement 5.1: name, colour, icon). Uses React 19's
 * `useActionState`; validation/DB errors from the Server Action are shown inline and never fail
 * silently (requirement 9.2). On success it navigates to the saved-href.
 */
export function CategoryForm({ category, onSavedHref = "/objetivos" }: CategoryFormProps) {
  const router = useRouter();
  const isEdit = Boolean(category);
  const action = isEdit ? updateCategoryAction : createCategoryAction;
  const [state, formAction, pending] = useActionState(action, IDLE_FORM_STATE);
  const [color, setColor] = useState<string>(category?.color ?? DEFAULT_COLOR);

  useEffect(() => {
    if (state.status === "success") router.push(onSavedHref);
  }, [state, router, onSavedHref]);

  return (
    <form action={formAction} className="flex w-full flex-col gap-lg">
      {category && <input type="hidden" name="id" value={category.id} />}
      <input type="hidden" name="color" value={color} />

      <Field label="Nombre" htmlFor="cat-name" required>
        <TextInput
          id="cat-name"
          name="name"
          defaultValue={category?.name}
          placeholder="p. ej. Salud"
          required
        />
      </Field>

      <ColorPicker label="Color" value={color} onChange={setColor} swatches={PASTEL_PALETTE} />

      <Field label="Icono" required>
        <IconPicker name="iconId" defaultValue={category?.iconId as IconId | undefined} tint={color} />
      </Field>

      {state.status === "error" && (
        <Text color="danger" variant="caption">
          {state.message}
        </Text>
      )}

      <div className="flex justify-end gap-sm">
        <Button type="button" variant="ghost" onClick={() => router.back()} disabled={pending}>
          Cancelar
        </Button>
        <Button type="submit" variant="primary" loading={pending} iconLeft="check">
          {isEdit ? "Guardar cambios" : "Crear categoría"}
        </Button>
      </div>
    </form>
  );
}
