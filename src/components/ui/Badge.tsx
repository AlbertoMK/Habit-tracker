import type { HTMLAttributes, ReactNode } from "react";
import { Icon } from "./Icon";
import type { IconId } from "@/lib/icons";
import { cn } from "@/lib/cn";

/** Semantic tone of the badge, mapped to status colour tokens. */
export type BadgeTone = "neutral" | "accent" | "success" | "danger" | "warning";
export type BadgeSize = "sm" | "md";

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  /** Semantic tone. @default "neutral" */
  tone?: BadgeTone;
  /** Size. @default "sm" */
  size?: BadgeSize;
  /** Optional leading icon id. */
  icon?: IconId;
  children?: ReactNode;
}

/**
 * Tone classes: soft tinted background + solid text, all from tokens. `neutral`
 * uses the sunken surface so it adapts to both themes.
 */
const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: "bg-surface-sunken text-text-secondary",
  accent: "bg-accent-soft text-accent",
  success: "bg-success-soft text-success",
  danger: "bg-danger-soft text-danger",
  warning: "bg-warning-soft text-warning",
};

const SIZE_CLASSES: Record<BadgeSize, string> = {
  sm: "text-xs px-sm py-xs gap-xs",
  md: "text-sm px-md py-xs gap-xs",
};

/**
 * Compact status pill (e.g. "Cumplido", "En riesgo"). Colour communicates state
 * first, in line with the "at a glance" design principle.
 *
 * @example <Badge tone="success" icon="check">Cumplido</Badge>
 */
export function Badge({
  tone = "neutral",
  size = "sm",
  icon,
  className,
  children,
  ...rest
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full font-bold whitespace-nowrap",
        TONE_CLASSES[tone],
        SIZE_CLASSES[size],
        className,
      )}
      {...rest}
    >
      {icon && <Icon id={icon} size={size === "sm" ? 12 : 14} />}
      {children}
    </span>
  );
}
