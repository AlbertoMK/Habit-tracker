"use server";

/**
 * Server Actions for categories (requirements 5.1, 1.5).
 *
 * Create/update are form-bound (return {@link FormState} for `useActionState`); delete is
 * imperative. Deleting a category does NOT delete its habits — the schema sets their
 * `category_id` to NULL via `ON DELETE SET NULL` (requirement 1.5).
 */
import { revalidatePath } from "next/cache";
import {
  createCategory,
  updateCategory,
  deleteCategory,
  type CreateCategoryInput,
} from "@/lib/db/repositories/categories";
import { logger } from "@/lib/logger";
import { toErrorMessage } from "./helpers";
import { fail, ok, type ActionResult, type FormState } from "./types";

const CATEGORY_PATHS = ["/objetivos", "/hoy", "/estadisticas"];

function revalidateCategoryViews(id?: string): void {
  for (const path of CATEGORY_PATHS) revalidatePath(path);
  if (id) revalidatePath(`/categoria/${id}`);
}

function parseCategoryForm(form: FormData): CreateCategoryInput {
  const name = form.get("name");
  const color = form.get("color");
  const iconId = form.get("iconId");
  return {
    name: typeof name === "string" ? name.trim() : "",
    color: typeof color === "string" ? color.trim() : "",
    iconId: typeof iconId === "string" ? iconId.trim() : "",
  };
}

export async function createCategoryAction(
  _prevState: FormState,
  form: FormData,
): Promise<FormState> {
  try {
    const category = await createCategory(parseCategoryForm(form));
    logger.info("category.created", { categoryId: category.id, name: category.name });
    revalidateCategoryViews(category.id);
    return { status: "success", id: category.id, message: "Categoría creada" };
  } catch (error) {
    logger.error("category.create_failed", { error: toErrorMessage(error, "unknown") });
    return { status: "error", message: toErrorMessage(error, "No se pudo crear la categoría") };
  }
}

export async function updateCategoryAction(
  _prevState: FormState,
  form: FormData,
): Promise<FormState> {
  const idValue = form.get("id");
  const id = typeof idValue === "string" ? idValue : "";
  if (!id) return { status: "error", message: "Falta el identificador de la categoría" };
  try {
    const updated = await updateCategory(id, parseCategoryForm(form));
    if (!updated) return { status: "error", message: "La categoría no existe" };
    logger.info("category.updated", { categoryId: id });
    revalidateCategoryViews(id);
    return { status: "success", id, message: "Cambios guardados" };
  } catch (error) {
    logger.error("category.update_failed", { categoryId: id, error: toErrorMessage(error, "unknown") });
    return { status: "error", message: toErrorMessage(error, "No se pudo guardar la categoría") };
  }
}

export async function deleteCategoryAction(id: string): Promise<ActionResult<undefined>> {
  try {
    await deleteCategory(id);
    logger.info("category.deleted", { categoryId: id });
    revalidateCategoryViews(id);
    return ok(undefined);
  } catch (error) {
    logger.error("category.delete_failed", { categoryId: id, error: toErrorMessage(error, "unknown") });
    return fail(toErrorMessage(error, "No se pudo eliminar la categoría"));
  }
}
