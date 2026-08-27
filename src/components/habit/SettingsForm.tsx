"use client";

import { useActionState, useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { ColorPicker } from "@/components/ui/ColorPicker";
import { Field, TextInput } from "@/components/habit/fields";
import { useTheme, ACCENT_PRESETS } from "@/components/layout/ThemeProvider";
import { useSoundEnabled } from "@/lib/audio";
import { updateSettingsAction } from "@/lib/actions/settings";
import { IDLE_FORM_STATE } from "@/lib/actions/types";
import { cn } from "@/lib/cn";
import type { Settings } from "@/lib/db/types";

export interface SettingsFormProps {
  settings: Settings;
}

/**
 * Settings form (requirement 8bis.1 + 4.1): theme, parametrizable palette and notification
 * email. Palette/theme changes apply LIVE via ThemeProvider (CSS vars + localStorage, no flash);
 * submitting persists them to the DB (durable source of truth for email reports, later phase).
 */
export function SettingsForm({ settings }: SettingsFormProps) {
  const { theme, setTheme, accent, setAccent, secondary, setSecondary, resetPalette } = useTheme();
  const { enabled: soundEnabled, setEnabled: setSoundEnabled } = useSoundEnabled();
  const [state, formAction, pending] = useActionState(updateSettingsAction, IDLE_FORM_STATE);
  const [danger, setDanger] = useState(settings.dangerColor);
  const [email, setEmail] = useState(settings.notificationEmail ?? "");

  // Apply the danger colour live (ThemeProvider only manages accent/secondary).
  useEffect(() => {
    document.documentElement.style.setProperty("--danger", danger);
  }, [danger]);

  return (
    <form action={formAction} className="flex w-full flex-col gap-lg">
      {/* Hidden inputs mirror the live client state so the action persists it. */}
      <input type="hidden" name="theme" value={theme} />
      <input type="hidden" name="accentColor" value={accent} />
      <input type="hidden" name="secondaryColor" value={secondary} />
      <input type="hidden" name="dangerColor" value={danger} />

      <Card padding="lg" className="flex flex-col gap-md">
        <Text variant="title">Tema</Text>
        <div className="flex gap-sm">
          {(["light", "dark"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setTheme(mode)}
              aria-pressed={theme === mode}
              className={cn(
                "flex flex-1 items-center justify-center gap-sm rounded-lg border-2 px-md py-md font-bold transition-colors",
                theme === mode
                  ? "border-accent bg-accent-soft text-accent"
                  : "border-border text-text-secondary hover:bg-surface-sunken",
              )}
            >
              <Icon id={mode === "light" ? "sun" : "moon"} size={20} />
              {mode === "light" ? "Claro" : "Oscuro"}
            </button>
          ))}
        </div>
      </Card>

      <Card padding="lg" className="flex flex-col gap-lg">
        <div className="flex items-center justify-between">
          <Text variant="title">Paleta</Text>
          <Button type="button" variant="ghost" size="sm" onClick={resetPalette}>
            Restablecer
          </Button>
        </div>
        <ColorPicker label="Color de acento" value={accent} onChange={setAccent} swatches={ACCENT_PRESETS} />
        <ColorPicker label="Color secundario" value={secondary} onChange={setSecondary} swatches={ACCENT_PRESETS} />
        <ColorPicker label="Color de alerta" value={danger} onChange={setDanger} swatches={ACCENT_PRESETS} />
      </Card>

      <Card padding="lg" className="flex flex-col gap-md">
        <Text variant="title">Sonidos</Text>
        <div className="flex items-center justify-between gap-md">
          <div className="flex items-center gap-sm">
            <Icon id={soundEnabled ? "check" : "close"} size={20} className="text-text-secondary" />
            <span className="text-sm text-text-secondary">
              Efectos de sonido al completar tareas, periodos y rachas.
            </span>
          </div>
          {/* Persisted to localStorage via useSoundEnabled (requirement 8bis.4); not part of the
              server-persisted settings form. */}
          <button
            type="button"
            role="switch"
            aria-checked={soundEnabled}
            aria-label="Activar sonidos"
            onClick={() => setSoundEnabled(!soundEnabled)}
            className={cn(
              "relative h-7 w-12 shrink-0 rounded-full transition-colors",
              soundEnabled ? "bg-accent" : "bg-surface-sunken border border-border",
            )}
          >
            <span
              className={cn(
                "absolute top-1 h-5 w-5 rounded-full bg-surface-elevated shadow-sm transition-all",
                soundEnabled ? "left-6" : "left-1",
              )}
            />
          </button>
        </div>
      </Card>

      <Card padding="lg" className="flex flex-col gap-md">
        <Text variant="title">Notificaciones</Text>
        <Field label="Email de notificaciones" htmlFor="s-email" hint="Recordatorios y reportes se enviarán aquí. Déjalo vacío para desactivar.">
          <TextInput
            id="s-email"
            name="notificationEmail"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="tucorreo@ejemplo.com"
          />
        </Field>
      </Card>

      {state.status === "error" && (
        <Text color="danger" variant="caption">
          {state.message}
        </Text>
      )}
      {state.status === "success" && (
        <Text color="success" variant="caption">
          {state.message ?? "Ajustes guardados"}
        </Text>
      )}

      <div className="flex justify-end">
        <Button type="submit" variant="primary" loading={pending} iconLeft="check">
          Guardar ajustes
        </Button>
      </div>
    </form>
  );
}
