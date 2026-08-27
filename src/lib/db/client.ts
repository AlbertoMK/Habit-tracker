import { createClient, type Client } from "@libsql/client";
import fs from "node:fs";
import path from "node:path";
import { readFileSync } from "node:fs";
import { logger } from "@/lib/logger";

/**
 * Single database connection for the whole app.
 *
 * The DB file path is configurable via DATABASE_PATH so that, in Docker, it can point
 * to a mounted persistent volume (see requirements.md section 8 — Stack técnico).
 * Defaults to a local `data/` folder for local development.
 */
const DEFAULT_DB_PATH = path.join(process.cwd(), "data", "habit-tracker.db");
const DB_PATH = process.env.DATABASE_PATH ?? DEFAULT_DB_PATH;

function ensureDataDirExists(dbPath: string) {
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

let clientSingleton: Client | null = null;
let schemaApplied = false;

export function getDb(): Client {
  if (!clientSingleton) {
    ensureDataDirExists(DB_PATH);
    clientSingleton = createClient({ url: `file:${DB_PATH}` });
  }
  return clientSingleton;
}

/**
 * Additive column migrations for DBs created before a column existed.
 *
 * `CREATE TABLE IF NOT EXISTS` never alters an already-existing table, so a dev DB created
 * before a new column was introduced would keep the old shape. SQLite has no
 * `ADD COLUMN IF NOT EXISTS`, so we introspect `PRAGMA table_info` first and only add the
 * column when it is missing. New columns MUST carry a DEFAULT so existing rows backfill
 * without violating NOT NULL. Fresh DBs already get the column from schema.sql, so this is a
 * no-op there.
 */
const COLUMN_MIGRATIONS: ReadonlyArray<{ table: string; column: string; definition: string }> = [
  // Per-habit pastel accent colour (requirement 1.1). Mirrors the schema.sql DEFAULT.
  { table: "habits", column: "color", definition: "TEXT NOT NULL DEFAULT '#B5EAD7'" },
];

async function applyPendingColumnMigrations(db: Client): Promise<void> {
  for (const { table, column, definition } of COLUMN_MIGRATIONS) {
    const info = await db.execute(`PRAGMA table_info(${table})`);
    const hasColumn = info.rows.some((row) => row.name === column);
    if (!hasColumn) {
      await db.execute(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
      logger.info("db.column_migrated", { table, column });
    }
  }
}

/**
 * Applies schema.sql idempotently (all statements use CREATE TABLE IF NOT EXISTS / IF NOT EXISTS).
 * Safe to call on every server startup.
 */
export async function ensureSchema(): Promise<void> {
  if (schemaApplied) return;
  try {
    const db = getDb();
    const schemaPath = path.join(process.cwd(), "src", "lib", "db", "schema.sql");
    const schemaSql = readFileSync(schemaPath, "utf-8");

    // Strip full-line and inline "--" comments, then split into individual statements on ";".
    const withoutComments = schemaSql
      .split("\n")
      .map((line) => {
        const commentIndex = line.indexOf("--");
        return commentIndex === -1 ? line : line.slice(0, commentIndex);
      })
      .join("\n");

    const statements = withoutComments
      .split(";")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    for (const statement of statements) {
      await db.execute(statement);
    }

    await applyPendingColumnMigrations(db);
    schemaApplied = true;
  } catch (error) {
    // Schema init failures (missing schema.sql, read-only volume, full disk, corrupt DB) would
    // otherwise surface to Server Components as an uncontextualized crash. Log structured
    // context for diagnosis, then re-throw so Next.js still renders its error page.
    logger.error("db.schema_init_failed", {
      dbPath: DB_PATH,
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}
