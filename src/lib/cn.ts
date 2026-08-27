/**
 * Minimal className combiner: joins truthy string fragments with a space.
 * Kept dependency-free (no clsx/tailwind-merge) to avoid extra installs.
 *
 * @example cn("a", cond && "b", undefined) // => "a b"
 */
export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}
