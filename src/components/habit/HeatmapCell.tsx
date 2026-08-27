import type { CSSProperties } from "react";
import { cn } from "@/lib/cn";

/**
 * Visual state of a single heatmap cell (requirement 7.1). Purely presentational — the caller
 * (compliance-aware data layer) decides which state/intensity/periodClosed a given day maps to;
 * this component never touches the DB.
 *  - `no-data`: no planned task nor record that day.
 *  - `met`: the day/period is fulfilled (full or partial intensity for multi-occurrence habits).
 *  - `failed`: the day/period ended without meeting the objective.
 */
export type HeatmapCellState = "no-data" | "met" | "failed";

/** Cell size. `sm` for dense combined heatmaps (many rows), `md` for a single-habit heatmap. */
export type HeatmapCellSize = "sm" | "md";

export interface HeatmapCellProps {
  /** What happened for this habit on this day. */
  state: HeatmapCellState;
  /** The habit's own accent colour (hex), used as the "met" fill (requirement 1.1). */
  color: string;
  /**
   * Whether the natural period this cell belongs to has already closed. The state border
   * (green/red) is shown ONLY when the period is closed (requirement 7.1). For 1×/period habits
   * the period resolves the same day, so callers pass `periodClosed=true` on completion; for
   * multi-occurrence habits it stays `false` until the whole period ends.
   */
  periodClosed: boolean;
  /**
   * Fraction (0..1) of the period's repetitions achieved so far, used as the fill intensity for
   * multi-occurrence habits while the period is still open. Ignored (treated as full) once the
   * period is closed. @default 1
   */
  intensity?: number;
  /** Cell size. @default "md" */
  size?: HeatmapCellSize;
  /** Human-readable day label (e.g. "15 ago") used to compose the native tooltip. */
  dateLabel?: string;
  /** Explicit tooltip text; when omitted it is composed from `dateLabel` + the state. */
  title?: string;
  className?: string;
}

const SIZE_PX: Record<HeatmapCellSize, number> = { sm: 16, md: 24 };
const BORDER_PX: Record<HeatmapCellSize, number> = { sm: 1.5, md: 2 };
/** Diagonal-stripe geometry per size: [stripe width, gap] in px. */
const STRIPE_PX: Record<HeatmapCellSize, [number, number]> = { sm: [1.5, 4], md: [2, 5] };

/** Darker-than-background stripe colour for the "failed" pattern (token-derived, theme-safe). */
const STRIPE_COLOR = "color-mix(in srgb, var(--color-text-secondary) 45%, var(--color-surface-sunken))";

function clampIntensity(value: number): number {
  if (Number.isNaN(value)) return 1;
  return Math.min(1, Math.max(0, value));
}

/** Human label for a state, accounting for an in-progress (partial, open-period) "met" cell. */
function stateText(state: HeatmapCellState, periodClosed: boolean, intensity: number): string {
  switch (state) {
    case "met":
      return !periodClosed && intensity < 1 ? "en progreso" : "cumplido";
    case "failed":
      return "fallido";
    default:
      return "sin datos";
  }
}

/**
 * Builds the inline style for a cell. Exported so the visual rules (fill/intensity/border/
 * stripes) can be unit-tested without a DOM.
 */
export function heatmapCellStyle({
  state,
  color,
  periodClosed,
  intensity = 1,
  size = "md",
}: Pick<HeatmapCellProps, "state" | "color" | "periodClosed" | "intensity" | "size">): CSSProperties {
  const dim = SIZE_PX[size];
  const borderWidth = BORDER_PX[size];
  const clamped = clampIntensity(intensity);

  // Border of state (green/red) only once the period has closed; otherwise a transparent border
  // keeps every cell the exact same footprint inside a grid.
  let borderColor = "transparent";
  if (periodClosed) {
    if (state === "met") borderColor = "var(--color-success)";
    else if (state === "failed") borderColor = "var(--color-danger)";
  }

  const base: CSSProperties = {
    width: dim,
    height: dim,
    boxSizing: "border-box",
    borderRadius: "var(--radius-sm)",
    border: `${borderWidth}px solid ${borderColor}`,
    // Neutral cell base (also the backdrop the partial "met" fill blends into).
    backgroundColor: "var(--color-surface-sunken)",
  };

  if (state === "met") {
    // Full colour when the period is closed; otherwise blend toward the neutral base by the
    // achieved intensity so 2/3 reads as a lighter tint than 3/3 (requirement 7.1).
    const fillPct = periodClosed ? 100 : Math.round(clamped * 100);
    base.backgroundColor = `color-mix(in srgb, ${color} ${fillPct}%, var(--color-surface-sunken))`;
  } else if (state === "failed") {
    // Diagonal-stripe pattern in a darker grey (never a flat colour) so it is unmistakably
    // different from "no-data" (requirement 7.1 / 8bis.5).
    const [stripe, gap] = STRIPE_PX[size];
    base.backgroundImage = `repeating-linear-gradient(45deg, ${STRIPE_COLOR} 0, ${STRIPE_COLOR} ${stripe}px, transparent ${stripe}px, transparent ${gap}px)`;
  }

  return base;
}

/**
 * A single heatmap cell (requirement 7.1). Small, purely presentational and reusable across the
 * individual heatmap, the combined heatmap and future category heatmaps — it renders one habit's
 * state for one day and nothing else. It carries a native `title` tooltip for at-a-glance context.
 */
export function HeatmapCell({
  state,
  color,
  periodClosed,
  intensity = 1,
  size = "md",
  dateLabel,
  title,
  className,
}: HeatmapCellProps) {
  const clamped = clampIntensity(intensity);
  const label = stateText(state, periodClosed, clamped);
  const tooltip = title ?? (dateLabel ? `${dateLabel} — ${label}` : label);

  return (
    <span
      className={cn("inline-block shrink-0", className)}
      style={heatmapCellStyle({ state, color, periodClosed, intensity: clamped, size })}
      title={tooltip}
      data-state={state}
    />
  );
}
