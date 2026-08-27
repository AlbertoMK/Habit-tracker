/**
 * Maps a habit's icon to a representative emoji for plain/HTML email decoration.
 *
 * The app's icon set is vector SVG (see `src/lib/icons/catalog.ts`), which cannot be embedded
 * as easily as a Unicode glyph inside an email client. For emails we therefore derive a simple,
 * universally-rendered emoji from the icon's thematic category, giving each reminder a friendly,
 * recognisable face without shipping SVGs that some mail clients strip.
 */
import { ICONS, type IconCategory, type IconId } from "../icons";

/** One representative emoji per thematic icon category. */
const CATEGORY_EMOJI: Record<IconCategory, string> = {
  health: "💪",
  food: "🥗",
  work: "💼",
  study: "📚",
  finance: "💰",
  leisure: "🎮",
  mindfulness: "🧘",
  social: "💬",
  home: "🏠",
  creativity: "🎨",
  system: "⭐",
};

/** Fallback when an icon id is unknown (e.g. legacy data). */
export const DEFAULT_HABIT_EMOJI = "🎯";

/**
 * Returns a representative emoji for the given habit icon id, falling back to a generic target
 * emoji when the id is not part of the catalog.
 */
export function emojiForIcon(iconId: string): string {
  const definition = ICONS[iconId as IconId];
  if (!definition) return DEFAULT_HABIT_EMOJI;
  return CATEGORY_EMOJI[definition.category] ?? DEFAULT_HABIT_EMOJI;
}
