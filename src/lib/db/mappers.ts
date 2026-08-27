/**
 * Typed coercion helpers for mapping raw libsql {@link Row} values into domain types.
 *
 * libsql cell values are `string | number | bigint | ArrayBuffer | null` (plus boolean
 * for some drivers). These helpers narrow those values safely so repositories never need
 * `as any` / `@ts-ignore` to read a column.
 */
import type { Row } from "@libsql/client";

export function asString(row: Row, key: string): string {
  const v = row[key];
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "bigint") return String(v);
  throw new Error(`Expected string for column "${key}", got ${typeof v}`);
}

export function asStringOrNull(row: Row, key: string): string | null {
  const v = row[key];
  if (v === null || v === undefined) return null;
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "bigint") return String(v);
  throw new Error(`Expected string|null for column "${key}", got ${typeof v}`);
}

export function asNumber(row: Row, key: string): number {
  const v = row[key];
  if (typeof v === "number") return v;
  if (typeof v === "bigint") return Number(v);
  if (typeof v === "string" && v.trim() !== "" && !Number.isNaN(Number(v))) {
    return Number(v);
  }
  throw new Error(`Expected number for column "${key}", got ${typeof v}`);
}

export function asNumberOrNull(row: Row, key: string): number | null {
  const v = row[key];
  if (v === null || v === undefined) return null;
  return asNumber(row, key);
}

/** SQLite stores booleans as integer 0/1. */
export function asBoolean(row: Row, key: string): boolean {
  return asNumber(row, key) !== 0;
}

/** Parses a JSON array column (TEXT) into a typed array, or null when absent. */
export function asJsonArrayOrNull<T>(row: Row, key: string): T[] | null {
  const v = row[key];
  if (v === null || v === undefined || v === "") return null;
  if (typeof v !== "string") {
    throw new Error(`Expected JSON string for column "${key}", got ${typeof v}`);
  }
  const parsed: unknown = JSON.parse(v);
  if (!Array.isArray(parsed)) {
    throw new Error(`Expected JSON array for column "${key}"`);
  }
  return parsed as T[];
}
