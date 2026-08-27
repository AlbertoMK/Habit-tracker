/**
 * Data-access layer for the single-row {@link Settings} table (theme, palette, email).
 *
 * The schema enforces `id = 1` and seeds a default row, so there is always exactly one row.
 * This repository therefore exposes `get`/`update` rather than full CRUD.
 */
import { z } from "zod";
import { getDb } from "../client";
import { asString, asStringOrNull } from "../mappers";
import { THEMES, type Settings } from "../types";
import type { Row } from "@libsql/client";

const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SETTINGS_ROW_ID = 1;

const updateSettingsSchema = z.object({
  theme: z.enum(THEMES).optional(),
  accentColor: z.string().regex(HEX_COLOR_RE, "accentColor must be a hex value").optional(),
  secondaryColor: z.string().regex(HEX_COLOR_RE, "secondaryColor must be a hex value").optional(),
  dangerColor: z.string().regex(HEX_COLOR_RE, "dangerColor must be a hex value").optional(),
  notificationEmail: z.string().regex(EMAIL_RE, "notificationEmail must be a valid email").nullable().optional(),
});

export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;

function mapSettings(row: Row): Settings {
  return {
    id: 1,
    theme: asString(row, "theme") as Settings["theme"],
    accentColor: asString(row, "accent_color"),
    secondaryColor: asString(row, "secondary_color"),
    dangerColor: asString(row, "danger_color"),
    notificationEmail: asStringOrNull(row, "notification_email"),
    updatedAt: asString(row, "updated_at"),
  };
}

export async function getSettings(): Promise<Settings> {
  const db = getDb();
  // Defensive: the schema seeds row 1, but ensure it exists in case of a fresh DB.
  await db.execute({ sql: `INSERT OR IGNORE INTO settings (id) VALUES (?)`, args: [SETTINGS_ROW_ID] });
  const res = await db.execute({ sql: `SELECT * FROM settings WHERE id = ?`, args: [SETTINGS_ROW_ID] });
  const row = res.rows[0];
  if (!row) throw new Error("Settings row is missing");
  return mapSettings(row);
}

export async function updateSettings(input: UpdateSettingsInput): Promise<Settings> {
  const data = updateSettingsSchema.parse(input);
  const sets: string[] = [];
  const args: (string | number | null)[] = [];

  const columnMap: Array<[keyof UpdateSettingsInput, string]> = [
    ["theme", "theme"],
    ["accentColor", "accent_color"],
    ["secondaryColor", "secondary_color"],
    ["dangerColor", "danger_color"],
    ["notificationEmail", "notification_email"],
  ];
  for (const [key, column] of columnMap) {
    if (key in data) {
      sets.push(`${column} = ?`);
      args.push((data[key] as string | null) ?? null);
    }
  }

  if (sets.length > 0) {
    sets.push("updated_at = ?");
    args.push(new Date().toISOString());
    args.push(SETTINGS_ROW_ID);
    const db = getDb();
    await db.execute({ sql: `UPDATE settings SET ${sets.join(", ")} WHERE id = ?`, args });
  }
  // Handle the discriminated null vs. numeric arg for id (kept as number above).
  const settings = await getSettings();
  return settings;
}
