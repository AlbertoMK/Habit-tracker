import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Padding scale for the card, mapped to spacing tokens. */
export type CardPadding = "none" | "sm" | "md" | "lg";

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  /** Inner padding. @default "md" */
  padding?: CardPadding;
  /**
   * When true, the card reacts to hover/press (lift + slight scale) — used for
   * tappable habit cards. The card itself moves; no overlay effects.
   * @default false
   */
  interactive?: boolean;
  /** Renders with a subtle accent-tinted background + border (e.g. highlight). */
  accented?: boolean;
  children?: ReactNode;
}

const PADDING_CLASSES: Record<CardPadding, string> = {
  none: "p-0",
  sm: "p-sm",
  md: "p-md",
  lg: "p-lg",
};

/**
 * Surface container for grouped content. Token-driven background, radius and
 * shadow. Set `interactive` for habit cards to get tactile hover/press feedback.
 *
 * @example <Card interactive padding="lg">…</Card>
 */
export function Card({
  padding = "md",
  interactive = false,
  accented = false,
  className,
  children,
  ...rest
}: CardProps) {
  return (
    <div
      className={cn(
        "w-full rounded-xl border shadow-card",
        "transition-[transform,box-shadow,background-color] duration-[var(--duration-base)] ease-[var(--ease-out-soft)]",
        accented
          ? "bg-accent-soft border-accent"
          : "bg-surface-elevated border-border",
        interactive &&
          "cursor-pointer hover:-translate-y-[2px] hover:shadow-lg active:translate-y-0 active:scale-[0.99]",
        PADDING_CLASSES[padding],
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}
