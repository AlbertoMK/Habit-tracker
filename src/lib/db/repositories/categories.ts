/**
 * Data-access layer for {@link Category} entities.
 *
 * All inputs are validated with zod before touching the database so callers get clear,
 * early errors instead of opaque SQL constraint failures. IDs are generated with nanoid.
 */
import { nanoid } from "nanoid";
import { z } from "zod";
import { getDb } from "../client";
import { asString } from "../mappers";
import type { Category } from "../types";
import type { Row } from "@libsql/client";

const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

const createCategorySchema = z.object({
  name: z.string().trim().min(1, "Category name is required"),
  color: z
    .string()
    .regex(HEX_COLOR_RE, "Color must be a hex value like #FF6B6B"),
  iconId: z.string().trim().min(1, "Category iconId is required"),
});

const updateCategorySchema = createCategorySchema.partial();

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;

function mapCategory(row: Row): Category {
  return {
    id: asString(row, "id"),
    name: asString(row, "name"),
    color: asString(row, "color"),
    iconId: asString(row, "icon_id"),
    createdAt: asString(row, "created_at"),
    updatedAt: asString(row, "updated_at"),
  };
}

export async function createCategory(input: CreateCategoryInput): Promise<Category> {
  const data = createCategorySchema.parse(input);
  const db = getDb();
  const id = nanoid();
  await db.execute({
    sql: `INSERT INTO categories (id, name, color, icon_id) VALUES (?, ?, ?, ?)`,
    args: [id, data.name, data.color, data.iconId],
  });
  const created = await getCategoryById(id);
  if (!created) throw new Error(`Failed to create category ${id}`);
  return created;
}

export async function getCategoryById(id: string): Promise<Category | null> {
  const db = getDb();
  const res = await db.execute({
    sql: `SELECT * FROM categories WHERE id = ?`,
    args: [id],
  });
  const row = res.rows[0];
  return row ? mapCategory(row) : null;
}

export async function listCategories(): Promise<Category[]> {
  const db = getDb();
  const res = await db.execute(`SELECT * FROM categories ORDER BY name COLLATE NOCASE ASC`);
  return res.rows.map(mapCategory);
}

export async function updateCategory(
  id: string,
  input: UpdateCategoryInput,
): Promise<Category | null> {
  const data = updateCategorySchema.parse(input);
  const sets: string[] = [];
  const args: (string | number | null)[] = [];

  if (data.name !== undefined) {
    sets.push("name = ?");
    args.push(data.name);
  }
  if (data.color !== undefined) {
    sets.push("color = ?");
    args.push(data.color);
  }
  if (data.iconId !== undefined) {
    sets.push("icon_id = ?");
    args.push(data.iconId);
  }

  if (sets.length > 0) {
    sets.push("updated_at = ?");
    args.push(new Date().toISOString());
    args.push(id);
    const db = getDb();
    await db.execute({
      sql: `UPDATE categories SET ${sets.join(", ")} WHERE id = ?`,
      args,
    });
  }
  return getCategoryById(id);
}

/**
 * Deletes a category. Per requirement 1.5, habits that belonged to it are NOT deleted;
 * their `category_id` is set to NULL automatically via `ON DELETE SET NULL` in the schema.
 */
export async function deleteCategory(id: string): Promise<void> {
  const db = getDb();
  await db.execute({ sql: `DELETE FROM categories WHERE id = ?`, args: [id] });
}
