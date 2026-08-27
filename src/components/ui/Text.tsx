import type { ElementType, HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Visual role of the text; drives size, weight and default HTML tag. */
export type TextVariant =
  | "display" // hero numbers / "at a glance" figures
  | "heading"
  | "title"
  | "body"
  | "caption"
  | "numeric-large"; // large key data points

/** Semantic colour token applied to the text. */
export type TextColor = "primary" | "secondary" | "accent" | "success" | "danger" | "on-accent";

export interface TextProps extends HTMLAttributes<HTMLElement> {
  /** Visual role. @default "body" */
  variant?: TextVariant;
  /** Colour token. @default "primary" */
  color?: TextColor;
  /** Override the rendered HTML element (defaults derived from `variant`). */
  as?: ElementType;
  /** Truncate to a single line with an ellipsis. */
  truncate?: boolean;
  children?: ReactNode;
}

/** Tailwind classes per variant (sizes/weights come from design tokens). */
const VARIANT_CLASSES: Record<TextVariant, string> = {
  display: "text-display font-extrabold leading-none tracking-tight",
  heading: "text-2xl font-bold leading-tight tracking-tight",
  title: "text-xl font-bold leading-snug",
  body: "text-base font-normal leading-normal",
  caption: "text-sm font-medium leading-normal",
  // Tabular figures keep changing numbers from shifting width during animations.
  "numeric-large": "text-3xl font-extrabold leading-none tabular-nums tracking-tight",
};

/** Default HTML tag per variant. */
const VARIANT_TAG: Record<TextVariant, ElementType> = {
  display: "h1",
  heading: "h2",
  title: "h3",
  body: "p",
  caption: "span",
  "numeric-large": "span",
};

/** Tailwind text-colour utility per colour token (all resolve to CSS vars). */
const COLOR_CLASSES: Record<TextColor, string> = {
  primary: "text-text-primary",
  secondary: "text-text-secondary",
  accent: "text-accent",
  success: "text-success",
  danger: "text-danger",
  "on-accent": "text-text-on-accent",
};

/**
 * Typographic primitive. Renders the appropriate semantic tag for its variant
 * (override with `as`) and applies size/weight/colour purely from design tokens.
 *
 * @example <Text variant="numeric-large" color="accent">12</Text>
 */
export function Text({
  variant = "body",
  color = "primary",
  as,
  truncate = false,
  className,
  children,
  ...rest
}: TextProps) {
  const Tag = as ?? VARIANT_TAG[variant];
  return (
    <Tag
      className={cn(
        VARIANT_CLASSES[variant],
        COLOR_CLASSES[color],
        truncate && "truncate",
        className,
      )}
      {...rest}
    >
      {children}
    </Tag>
  );
}
