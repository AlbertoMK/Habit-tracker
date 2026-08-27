import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Icon } from "./Icon";
import type { IconId } from "@/lib/icons";
import { cn } from "@/lib/cn";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Visual style. @default "primary" */
  variant?: ButtonVariant;
  /** Size (drives padding + font-size from tokens). @default "md" */
  size?: ButtonSize;
  /** Optional leading icon id from the catalog. */
  iconLeft?: IconId;
  /** Optional trailing icon id from the catalog. */
  iconRight?: IconId;
  /** When true, shows a spinner and disables interaction. */
  loading?: boolean;
  /** Stretch to fill the available width. */
  fullWidth?: boolean;
  children?: ReactNode;
}

/**
 * Colour classes per variant. All colours come from tokens; the subtle bottom
 * inset shadow gives the chunky, tactile Duolingo-style press feel and is built
 * from the same accent/secondary tokens (via color-mix) so it follows the
 * user's palette.
 */
const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-accent text-text-on-accent hover:bg-accent-hover shadow-[inset_0_-4px_0_var(--accent-hover)] active:shadow-none",
  secondary:
    "bg-secondary text-text-on-accent hover:bg-secondary-hover shadow-[inset_0_-4px_0_var(--secondary-hover)] active:shadow-none",
  ghost:
    "bg-transparent text-text-primary hover:bg-surface-sunken",
  danger:
    "bg-danger text-text-on-accent hover:bg-danger-hover shadow-[inset_0_-4px_0_var(--danger-hover)] active:shadow-none",
};

/** Size classes: named spacing + font-size tokens, and matching icon sizes. */
const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "text-sm px-md py-xs rounded-md",
  md: "text-base px-lg py-sm rounded-lg",
  lg: "text-lg px-xl py-md rounded-lg",
};

/** Gap between icon and label, per size (applied to the inner flex row). */
const GAP_CLASSES: Record<ButtonSize, string> = {
  sm: "gap-xs",
  md: "gap-sm",
  lg: "gap-sm",
};

const ICON_SIZE: Record<ButtonSize, number> = { sm: 16, md: 20, lg: 24 };

/**
 * Primary interactive control. Fully token-driven and parametrized via props
 * (variant/size/icons/loading). Press feedback uses a small scale + the inset
 * shadow flattening, i.e. the element itself moves rather than an overlay.
 *
 * @example <Button variant="primary" size="lg" iconLeft="check">Done</Button>
 */
export function Button({
  variant = "primary",
  size = "md",
  iconLeft,
  iconRight,
  loading = false,
  fullWidth = false,
  disabled,
  className,
  children,
  ...rest
}: ButtonProps) {
  const iconSize = ICON_SIZE[size];
  const isDisabled = disabled || loading;

  return (
    <button
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={cn(
        "relative inline-flex items-center justify-center font-bold select-none",
        "transition-[transform,background-color,box-shadow] duration-[var(--duration-fast)] ease-[var(--ease-out-soft)]",
        "active:translate-y-[2px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
        "disabled:opacity-50 disabled:pointer-events-none",
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        fullWidth && "w-full",
        className,
      )}
      {...rest}
    >
      {/* Spinner overlays the label so button width stays stable while loading. */}
      {loading && (
        <span
          aria-hidden
          className="absolute inline-block rounded-full border-2 border-current border-r-transparent"
          style={{
            width: iconSize,
            height: iconSize,
            animation: "token-spin 0.6s linear infinite",
          }}
        />
      )}
      <span className={cn("inline-flex items-center", GAP_CLASSES[size], loading && "invisible")}>
        {iconLeft && <Icon id={iconLeft} size={iconSize} />}
        {children}
        {iconRight && <Icon id={iconRight} size={iconSize} />}
      </span>
    </button>
  );
}
