"use client";

import { useId, type InputHTMLAttributes } from "react";
import { Icon } from "./Icon";
import { cn } from "@/lib/cn";

export interface ColorPickerProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> {
  /** Currently selected colour (hex). */
  value: string;
  /** Called with the new hex colour when the user picks one. */
  onChange: (color: string) => void;
  /** Optional label shown above the control. */
  label?: string;
  /** Predefined quick-pick swatches. */
  swatches?: readonly string[];
  /**
   * When true, hides the free-form native colour input and lets the user pick ONLY from
   * `swatches` — used to restrict a habit to the shared pastel palette (requirement 8bis.1).
   */
  swatchesOnly?: boolean;
}

/**
 * Colour selector for the settings palette. Combines a styled native colour
 * input (for arbitrary colours) with a row of predefined swatches for quick
 * picks. Emits plain hex strings via `onChange`; it is fully controlled and
 * holds no colour of its own, so it works for both accent and secondary.
 *
 * @example
 * <ColorPicker label="Acento" value={accent} onChange={setAccent} swatches={ACCENT_PRESETS} />
 */
export function ColorPicker({
  value,
  onChange,
  label,
  swatches,
  swatchesOnly = false,
  className,
  id,
  ...rest
}: ColorPickerProps) {
  const autoId = useId();
  const inputId = id ?? autoId;

  return (
    <div className={cn("flex flex-col gap-sm", className)}>
      {label && (
        <label htmlFor={inputId} className="text-sm font-bold text-text-primary">
          {label}
        </label>
      )}

      <div className="flex items-center gap-md">
        {/* The native input is visually hidden behind a round preview swatch so
            it inherits the OS colour dialog while matching our design language.
            In `swatchesOnly` mode the preview is static (no free-form picking). */}
        <div
          className="relative h-11 w-11 shrink-0 overflow-hidden rounded-full border-2 border-border shadow-sm"
          style={{ background: value }}
        >
          {!swatchesOnly && (
            <input
              id={inputId}
              type="color"
              value={value}
              onChange={(e) => onChange(e.target.value)}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              {...rest}
            />
          )}
        </div>

        <span className="font-mono text-sm uppercase text-text-secondary">{value}</span>
      </div>

      {swatches && swatches.length > 0 && (
        <div className="flex flex-wrap gap-sm">
          {swatches.map((color) => {
            const selected = color.toLowerCase() === value.toLowerCase();
            return (
              <button
                key={color}
                type="button"
                aria-label={`Elegir color ${color}`}
                aria-pressed={selected}
                onClick={() => onChange(color)}
                className={cn(
                  "flex h-8 w-8 items-center justify-center rounded-full border-2 transition-transform duration-[var(--duration-fast)] ease-[var(--ease-bounce)]",
                  selected ? "border-text-primary scale-110" : "border-transparent hover:scale-110",
                )}
                style={{ background: color }}
              >
                {selected && <Icon id="check" size={16} className="text-text-on-accent" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
