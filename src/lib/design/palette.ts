/**
 * Shared design palette for user-selectable habit/category accent colours (requirements 1.1
 * and 8bis.1).
 *
 * All entries are soft PASTEL tones with roughly matched saturation/luminosity so that many
 * habits shown together (cards, heatmaps, charts) coexist without any one looking louder than
 * the others. Kept as a single source of truth so the ColorPicker swatches, form defaults and
 * validation all reference the same list.
 *
 * These are intentionally raw hex constants (not CSS tokens): they are USER DATA — a fixed menu
 * of choices persisted per habit — not theme surface/state tokens. Surface and status colours
 * still come from the design tokens in globals.css.
 */

/** Regex for a 6-digit hex colour (e.g. "#B5EAD7"). Shared with the repository zod schema. */
export const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

/**
 * Curated pastel swatches. ~14 coherent tones spanning the hue wheel (pinks → warm →
 * greens → blues → purples) at a similar pastel lightness.
 */
export const PASTEL_PALETTE = [
  "#FFD6E8", // blossom pink
  "#FFB7B2", // coral
  "#FFDAC1", // peach
  "#FFE9A8", // butter
  "#E2F0CB", // light lime
  "#B5EAD7", // mint
  "#A0E7E5", // aqua
  "#A2D2FF", // sky blue
  "#B5C7F0", // cornflower
  "#C7CEEA", // periwinkle
  "#D6C4F0", // lavender
  "#EAC4F0", // orchid
  "#F0C4D9", // rose
  "#D9EAD3", // sage
] as const;

export type PastelColor = (typeof PASTEL_PALETTE)[number];

/**
 * Default habit colour when none is inherited/chosen. Matches the `color` DEFAULT in
 * schema.sql so the DB and the app agree on the fallback.
 */
export const DEFAULT_HABIT_COLOR: PastelColor = "#B5EAD7";

/** Whether a string is a valid 6-digit hex colour. */
export function isHexColor(value: string): boolean {
  return HEX_COLOR_RE.test(value);
}
