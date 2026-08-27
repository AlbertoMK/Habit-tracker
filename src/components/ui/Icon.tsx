import type { CSSProperties, SVGProps } from "react";
import { ICONS, type IconId } from "@/lib/icons";
import { cn } from "@/lib/cn";

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, "id"> {
  /** Id of the icon to render, from the typed {@link ICONS} catalog. */
  id: IconId;
  /**
   * Rendered width/height in pixels. Icons are square (24×24 viewBox).
   * @default 24
   */
  size?: number;
  /**
   * Stroke width applied uniformly so every icon shares the same visual weight.
   * @default 2
   */
  strokeWidth?: number;
  /**
   * Accessible label. When omitted the icon is treated as decorative
   * (`aria-hidden`). a11y is out of scope for this project, but this keeps the
   * DOM sensible at no cost.
   */
  label?: string;
}

/**
 * Renders an SVG icon from the shared catalog with a consistent outline style.
 *
 * Colour is inherited via `currentColor`, so callers control it purely through
 * text-colour tokens (e.g. `className="text-accent"`) — no colour is hardcoded
 * inside the icon.
 *
 * @example <Icon id="fire" className="text-warning" size={32} />
 */
export function Icon({
  id,
  size = 24,
  strokeWidth = 2,
  label,
  className,
  style,
  ...rest
}: IconProps) {
  const def = ICONS[id];
  const mergedStyle: CSSProperties = { color: "inherit", ...style };

  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      role={label ? "img" : undefined}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      className={cn("inline-block shrink-0", className)}
      style={mergedStyle}
      {...rest}
    >
      {def.paths.map((d, i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  );
}
