"use client";

import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import { ICONS, ICON_IDS, type IconId } from "@/lib/icons";

export interface IconPickerProps {
  /** Form field name; a hidden input with the selected id is submitted under this name. */
  name: string;
  /** Initially selected icon id. */
  defaultValue?: IconId;
  /** Colour to tint the selected icon with (e.g. the category colour). */
  tint?: string;
}

/**
 * Grid picker over the shared icon catalog (requirement 5.3). Used for both habit and category
 * icons. Keeps the selection in a hidden input so it works inside a plain `<form>` submitted to
 * a Server Action. System/semantic icons are excluded from the choices.
 */
export function IconPicker({ name, defaultValue, tint }: IconPickerProps) {
  const choices = ICON_IDS.filter((id) => ICONS[id].category !== "system");
  const [selected, setSelected] = useState<IconId>(defaultValue ?? choices[0]);

  return (
    <div className="flex flex-col gap-sm">
      <input type="hidden" name={name} value={selected} />
      <div className="grid grid-cols-6 gap-sm sm:grid-cols-8">
        {choices.map((id) => {
          const isSelected = id === selected;
          return (
            <button
              key={id}
              type="button"
              aria-label={ICONS[id].label}
              aria-pressed={isSelected}
              onClick={() => setSelected(id)}
              className={cn(
                "flex aspect-square items-center justify-center rounded-lg border-2 transition-transform duration-[var(--duration-fast)] ease-[var(--ease-bounce)]",
                isSelected
                  ? "border-accent bg-accent-soft scale-105"
                  : "border-border bg-surface hover:scale-105",
              )}
              style={isSelected && tint ? { color: tint } : undefined}
            >
              <Icon id={id} size={22} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
