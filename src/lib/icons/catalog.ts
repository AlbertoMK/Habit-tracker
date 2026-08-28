/**
 * Icon catalog.
 *
 * A single, typed source of truth for every icon used across the app. Each icon
 * is defined as one or more SVG `<path>` `d` strings drawn on a 24×24 grid with
 * a consistent outline style (no fills, `stroke="currentColor"`, uniform
 * stroke-width applied by the {@link Icon} component). This keeps the whole set
 * visually coherent (Duolingo-style: bold, simple, recognisable).
 *
 * These are intentionally simple geometric placeholders — the structure and
 * style consistency matter more than final artwork.
 */

/** Thematic groupings for icons, used for pickers/organisation. */
export const ICON_CATEGORIES = [
  "health",
  "food",
  "work",
  "study",
  "finance",
  "leisure",
  "mindfulness",
  "social",
  "home",
  "creativity",
  "system",
] as const;

export type IconCategory = (typeof ICON_CATEGORIES)[number];

/** Definition of a single icon in the catalog. */
export interface IconDefinition {
  /** Human-readable label (also used as default accessible label). */
  label: string;
  /** Thematic grouping this icon belongs to. */
  category: IconCategory;
  /**
   * List of SVG path `d` attributes. Rendered as stroked `<path>` elements by
   * the {@link Icon} component on a `0 0 24 24` viewBox.
   */
  paths: string[];
}

/**
 * The icon catalog. Keys are stable icon ids referenced via `<Icon id="..." />`.
 * `satisfies` preserves the literal key union for {@link IconId} while enforcing
 * the {@link IconDefinition} shape.
 */
export const ICONS = {
  /* ---- Health / sport ---- */
  dumbbell: {
    label: "Dumbbell",
    category: "health",
    paths: ["M4 9v6M7 6v12M17 6v12M20 9v6M7 12h10"],
  },
  heartbeat: {
    label: "Heartbeat",
    category: "health",
    paths: [
      "M12 20S4 15 4 9.5A3.5 3.5 0 0 1 12 7a3.5 3.5 0 0 1 8 2.5c0 1.4-.5 2.7-1.3 3.9",
      "M3 13h4l1.5-3 2 5 1.5-2h5",
    ],
  },

  /* ---- Food ---- */
  apple: {
    label: "Apple",
    category: "food",
    paths: [
      "M12 8c0-2 1.4-3 3-3-.2 1.8-1.2 3-3 3z",
      "M12 8c-2.2 0-4 1.7-4 4.3C8 16 10 21 12 21s4-5 4-8.7C16 9.7 14.2 8 12 8z",
    ],
  },
  water: {
    label: "Glass of water",
    category: "food",
    paths: ["M6 4h12l-1.2 15a2 2 0 0 1-2 1.8H9.2a2 2 0 0 1-2-1.8L6 4z", "M7 9h10"],
  },

  /* ---- Work ---- */
  briefcase: {
    label: "Briefcase",
    category: "work",
    paths: ["M4 8h16v11H4z", "M9 8V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2", "M4 13h16"],
  },
  laptop: {
    label: "Laptop",
    category: "work",
    paths: ["M6 6h12v9H6z", "M3 19h18l-1.5-3H4.5z"],
  },

  /* ---- Study ---- */
  book: {
    label: "Open book",
    category: "study",
    paths: [
      "M12 6c-2-1.5-5-1.5-7 0v12c2-1.5 5-1.5 7 0 2-1.5 5-1.5 7 0V6c-2-1.5-5-1.5-7 0z",
      "M12 6v12",
    ],
  },
  graduation: {
    label: "Graduation cap",
    category: "study",
    paths: ["M12 4 2 9l10 5 10-5-10-5z", "M6 11v5c0 1 2.7 3 6 3s6-2 6-3v-5"],
  },

  /* ---- Finance ---- */
  coins: {
    label: "Coins",
    category: "finance",
    paths: [
      "M4 7c0-1.7 3.1-3 7-3s7 1.3 7 3-3.1 3-7 3-7-1.3-7-3z",
      "M4 7v5c0 1.7 3.1 3 7 3s7-1.3 7-3V7",
      "M4 12v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5",
    ],
  },
  wallet: {
    label: "Wallet",
    category: "finance",
    paths: [
      "M4 7h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h11",
      "M15 13a1.5 1.5 0 1 0 3 0 1.5 1.5 0 0 0-3 0z",
    ],
  },

  /* ---- Leisure ---- */
  gamepad: {
    label: "Game controller",
    category: "leisure",
    paths: [
      "M7 8h10a4 4 0 0 1 4 4v1a3 3 0 0 1-5.4 1.8L14 13H10l-1.6 1.8A3 3 0 0 1 3 13v-1a4 4 0 0 1 4-4z",
      "M8 11v2M7 12h2M15.5 11.5h.01M17.5 13h.01",
    ],
  },
  music: {
    label: "Music note",
    category: "leisure",
    paths: [
      "M9 18V6l10-2v12",
      "M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z",
      "M19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z",
    ],
  },

  /* ---- Mindfulness ---- */
  lotus: {
    label: "Lotus / meditation",
    category: "mindfulness",
    paths: [
      "M12 13c-3 0-5-2-5-5 2 0 4 1 5 3 1-2 3-3 5-3 0 3-2 5-5 5z",
      "M4 13c2 0 4 1 5 3-2 1-4 1-6-1 .2-1 .5-1.6 1-2z",
      "M20 13c-2 0-4 1-5 3 2 1 4 1 6-1-.2-1-.5-1.6-1-2z",
    ],
  },
  leaf: {
    label: "Leaf",
    category: "mindfulness",
    paths: ["M5 19c0-8 5-13 14-13 0 9-5 14-13 14", "M8 16c1.5-4 4-6 8-7"],
  },

  /* ---- Social ---- */
  chat: {
    label: "Chat bubble",
    category: "social",
    paths: ["M4 5h16v10H9l-4 4V5z"],
  },
  users: {
    label: "People",
    category: "social",
    paths: [
      "M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
      "M2.5 20a5.5 5.5 0 0 1 11 0",
      "M16 5.2a3 3 0 0 1 0 5.6",
      "M17 14.2c2.4.7 3.5 2.4 3.5 5.8",
    ],
  },

  /* ---- Home ---- */
  house: {
    label: "House",
    category: "home",
    paths: ["M4 11 12 4l8 7", "M6 10v9h12v-9", "M10 19v-5h4v5"],
  },
  bed: {
    label: "Bed",
    category: "home",
    paths: ["M3 8v11", "M3 13h18v6", "M21 19v-4a3 3 0 0 0-3-3H3", "M7 12V9a1 1 0 0 1 1-1h3v4"],
  },

  /* ---- Creativity ---- */
  palette: {
    label: "Palette",
    category: "creativity",
    paths: [
      "M12 3a9 9 0 0 0 0 18c1.7 0 2-1.3 1.2-2.2-.8-.9-.5-2.2.8-2.2H17a4 4 0 0 0 4-4c0-5-4-9.6-9-9.6z",
      "M7.5 11.5h.01M11 8h.01M15.5 9h.01",
    ],
  },
  brush: {
    label: "Paint brush",
    category: "creativity",
    paths: ["M14 4l6 6-7 7-6-6 7-7z", "M7 11l-3 3c-1 1-1 4-1 5 1 0 4 0 5-1l3-3"],
  },

  /* ---- System / semantic ---- */
  fire: {
    label: "Streak flame",
    category: "system",
    paths: [
      "M12 3c1 3-1 4-2 6-1 1.5-1 3 0 4 .6-1 1.6-1.6 2-3 1 2 3 3 3 6a5 5 0 0 1-10 0c0-2 1-4 3-5-.5 2 .5 3 1.5 3.6",
    ],
  },
  check: {
    label: "Check",
    category: "system",
    paths: ["M4 12l5 5L20 6"],
  },
  plus: {
    label: "Add",
    category: "system",
    paths: ["M12 5v14M5 12h14"],
  },
  close: {
    label: "Close",
    category: "system",
    paths: ["M6 6l12 12M18 6L6 18"],
  },
  gear: {
    label: "Settings",
    category: "system",
    paths: [
      "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
      "M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z",
    ],
  },
  ellipsis: {
    label: "More actions",
    category: "system",
    paths: [
      "M6 12h.01",
      "M12 12h.01",
      "M18 12h.01",
    ],
  },
  pencil: {
    label: "Edit",
    category: "system",
    paths: ["M4 20h4l10-10-4-4L4 16v4z", "M13.5 6.5l4 4"],
  },
  archive: {
    label: "Archive",
    category: "system",
    paths: ["M3 5h18v4H3z", "M5 9v10h14V9", "M9 13h6"],
  },
  trash: {
    label: "Delete",
    category: "system",
    paths: ["M4 7h16", "M6 7v13h12V7", "M9 7V4h6v3", "M10 11v6M14 11v6"],
  },
  refresh: {
    label: "Reactivate",
    category: "system",
    paths: [
      "M20 11a8 8 0 0 0-14-4.5L4 8",
      "M4 4v4h4",
      "M4 13a8 8 0 0 0 14 4.5L20 16",
      "M20 20v-4h-4",
    ],
  },
  calendar: {
    label: "Calendar",
    category: "system",
    paths: ["M4 6h16v14H4z", "M4 10h16", "M8 3v4M16 3v4"],
  },
  chart: {
    label: "Statistics",
    category: "system",
    paths: ["M4 20V4", "M4 20h16", "M8 16v-4M12 16V8M16 16v-6"],
  },
  home: {
    label: "Home",
    category: "system",
    paths: ["M4 11 12 4l8 7", "M6 10v9h12v-9"],
  },
  target: {
    label: "Goals",
    category: "system",
    paths: [
      "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z",
      "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
      "M12 12h.01",
    ],
  },
  "chevron-left": {
    label: "Previous",
    category: "system",
    paths: ["M15 6l-6 6 6 6"],
  },
  "chevron-right": {
    label: "Next",
    category: "system",
    paths: ["M9 6l6 6-6 6"],
  },
  sun: {
    label: "Light theme",
    category: "system",
    paths: [
      "M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z",
      "M12 2v2M12 20v2M4 12H2M22 12h-2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19",
    ],
  },
  moon: {
    label: "Dark theme",
    category: "system",
    paths: ["M20 14a8 8 0 0 1-10-10 8 8 0 1 0 10 10z"],
  },
} satisfies Record<string, IconDefinition>;

/** Union of all valid icon ids in the catalog. */
export type IconId = keyof typeof ICONS;

/** All icon ids as an array (useful for pickers/galleries). */
export const ICON_IDS = Object.keys(ICONS) as IconId[];
