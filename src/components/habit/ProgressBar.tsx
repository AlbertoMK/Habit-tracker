import { cn } from "@/lib/cn";

export interface ProgressBarProps {
  /** 0–100 percentage. */
  percent: number;
  /** Colour token to fill with. @default "accent" */
  tone?: "accent" | "success" | "danger" | "warning";
  className?: string;
  "aria-label"?: string;
}

const TONE_FILL: Record<NonNullable<ProgressBarProps["tone"]>, string> = {
  accent: "bg-accent",
  success: "bg-success",
  danger: "bg-danger",
  warning: "bg-warning",
};

/**
 * Token-driven progress bar with a smooth width transition (requirement 8bis.5 — value changes
 * animate, never jump). Colour communicates state alongside the fill length.
 */
export function ProgressBar({ percent, tone = "accent", className, ...rest }: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, percent));
  return (
    <div
      className={cn("h-3 w-full overflow-hidden rounded-full bg-surface-sunken", className)}
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      {...rest}
    >
      <div
        className={cn("h-full rounded-full", TONE_FILL[tone])}
        style={{
          width: `${clamped}%`,
          transition: "width var(--duration-slow) var(--ease-out-soft), background-color var(--duration-base)",
        }}
      />
    </div>
  );
}
