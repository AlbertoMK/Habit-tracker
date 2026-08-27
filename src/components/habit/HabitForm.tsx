"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { Icon } from "@/components/ui/Icon";
import { ColorPicker } from "@/components/ui/ColorPicker";
import { Field, TextInput, Select } from "./fields";
import { IconPicker } from "./IconPicker";
import { CategoryOverlapDialog } from "./CategoryOverlapDialog";
import { createHabitAction, updateHabitAction } from "@/lib/actions/habits";
import { IDLE_FORM_STATE } from "@/lib/actions/types";
import { DEFAULT_HABIT_COLOR, PASTEL_PALETTE } from "@/lib/design/palette";
import type { Category, Habit, RecurrencePeriod, ValueType } from "@/lib/db/types";
import type { IconId } from "@/lib/icons";

export interface HabitFormProps {
  categories: Category[];
  /** Existing habit to edit; omit to create. */
  habit?: Habit;
}

/** Standard predefined units (requirement 1.3) plus a custom escape hatch. */
const STANDARD_UNITS: Array<{ value: string; label: string }> = [
  { value: "km", label: "km" },
  { value: "minutes", label: "minutos" },
  { value: "times", label: "veces" },
];

const WEEKDAYS: Array<{ value: number; label: string }> = [
  { value: 1, label: "Lun" },
  { value: 2, label: "Mar" },
  { value: 3, label: "Mié" },
  { value: 4, label: "Jue" },
  { value: 5, label: "Vie" },
  { value: 6, label: "Sáb" },
  { value: 7, label: "Dom" },
];

/**
 * Shared create/edit habit form (requirement 7.4) covering EVERY field of the model: title,
 * quote, category, icon, value type (boolean/numeric with unit + threshold + comparator),
 * threshold mode (for multi-occurrence numeric), mandatory recurrence (X per day/week/month),
 * optional manual weekdays, optional end date and optional reminder hours.
 *
 * Conditional fields appear only when relevant (e.g. threshold mode only for numeric habits
 * with more than one occurrence per period). Uses React 19 `useActionState`; Server Action
 * errors are shown inline (requirement 9.2).
 */
export function HabitForm({ categories, habit }: HabitFormProps) {
  const router = useRouter();
  const isEdit = Boolean(habit);
  const action = isEdit ? updateHabitAction : createHabitAction;
  const [state, formAction, pending] = useActionState(action, IDLE_FORM_STATE);

  const [valueType, setValueType] = useState<ValueType>(habit?.valueType ?? "boolean");
  const [period, setPeriod] = useState<RecurrencePeriod>(habit?.recurrencePeriod ?? "day");
  const [times, setTimes] = useState<number>(habit?.recurrenceTimes ?? 1);

  // Category + per-habit colour (requirement 1.1). Choosing a category PRE-FILLS the colour with
  // that category's colour as a default, but the user can freely override it afterwards. Once the
  // user picks a colour manually (or when editing an existing habit that already has one) we stop
  // auto-overriding on category change.
  const [categoryId, setCategoryId] = useState<string>(habit?.categoryId ?? "");
  const initialColor =
    habit?.color ??
    categories.find((c) => c.id === (habit?.categoryId ?? ""))?.color ??
    DEFAULT_HABIT_COLOR;
  const [color, setColor] = useState<string>(initialColor);
  const colorTouched = useRef<boolean>(Boolean(habit?.color));

  function handleCategoryChange(nextId: string): void {
    setCategoryId(nextId);
    if (!colorTouched.current) {
      const inherited = categories.find((c) => c.id === nextId)?.color;
      if (inherited) setColor(inherited);
    }
  }

  function handleColorChange(next: string): void {
    colorTouched.current = true;
    setColor(next);
  }

  // Unit selection: a standard unit or a custom free-text name.
  const initialUnitIsStandard =
    habit?.numericUnit != null && STANDARD_UNITS.some((u) => u.value === habit.numericUnit);
  const [unitChoice, setUnitChoice] = useState<string>(
    habit?.numericUnit == null ? "km" : initialUnitIsStandard ? habit.numericUnit : "custom",
  );
  const [customUnit, setCustomUnit] = useState<string>(
    habit?.numericUnit != null && !initialUnitIsStandard ? habit.numericUnit : "",
  );

  const resolvedUnit = unitChoice === "custom" ? customUnit : unitChoice;
  const isNumeric = valueType === "numeric";
  const showThresholdMode = isNumeric && times > 1;
  const showWeekdays = period !== "day";

  const [reminderHours, setReminderHours] = useState<string[]>(habit?.reminderHours ?? []);

  const manualSet = useMemo(() => new Set(habit?.manualWeekdays ?? []), [habit]);

  useEffect(() => {
    if (state.status === "success") {
      router.push(habit ? `/habito/${habit.id}` : "/objetivos");
    }
    // For "requires_assignment_confirmation" we DON'T navigate yet — the overlap dialog below
    // handles the one-time prompt (requirement 3.1) and navigates once resolved.
  }, [state, router, habit]);

  return (
    <form action={formAction} className="flex w-full flex-col gap-lg">
      {habit && <input type="hidden" name="id" value={habit.id} />}

      <Field label="Título" htmlFor="h-title" required>
        <TextInput id="h-title" name="title" defaultValue={habit?.title} placeholder="p. ej. Salir a correr" required />
      </Field>

      <Field label="Frase motivacional" htmlFor="h-quote" hint="Opcional">
        <TextInput id="h-quote" name="quote" defaultValue={habit?.quote ?? ""} placeholder="p. ej. Un día más, un paso más" />
      </Field>

      <Field label="Categoría" htmlFor="h-category" hint="Opcional — máximo una">
        <Select
          id="h-category"
          name="categoryId"
          value={categoryId}
          onChange={(e) => handleCategoryChange(e.target.value)}
        >
          <option value="">Sin categoría</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </Field>

      <Field label="Icono" required>
        <IconPicker name="iconId" defaultValue={habit?.iconId as IconId | undefined} />
      </Field>

      {/* ---- Per-habit colour (requirement 1.1) ---- */}
      <Field label="Color" hint="Se hereda de la categoría al elegirla; puedes cambiarlo">
        <input type="hidden" name="color" value={color} />
        <ColorPicker value={color} onChange={handleColorChange} swatches={PASTEL_PALETTE} />
      </Field>

      {/* ---- Value type ---- */}
      <Field label="Tipo de valor" required>
        <Select
          name="valueType"
          value={valueType}
          onChange={(e) => setValueType(e.target.value as ValueType)}
        >
          <option value="boolean">Sí / No (booleano)</option>
          <option value="numeric">Numérico (con cantidad)</option>
        </Select>
      </Field>

      {isNumeric && (
        <div className="grid gap-md rounded-lg border border-border bg-surface-sunken p-md sm:grid-cols-2">
          <Field label="Unidad" required>
            <Select value={unitChoice} onChange={(e) => setUnitChoice(e.target.value)}>
              {STANDARD_UNITS.map((u) => (
                <option key={u.value} value={u.value}>
                  {u.label}
                </option>
              ))}
              <option value="custom">Personalizada…</option>
            </Select>
          </Field>
          {unitChoice === "custom" && (
            <Field label="Nombre de la unidad" required>
              <TextInput
                value={customUnit}
                onChange={(e) => setCustomUnit(e.target.value)}
                placeholder="p. ej. páginas"
              />
            </Field>
          )}
          {/* Hidden field carries the resolved unit to the action. */}
          <input type="hidden" name="numericUnit" value={resolvedUnit} />

          <Field label="Umbral" htmlFor="h-threshold" required>
            <TextInput
              id="h-threshold"
              name="numericThreshold"
              type="number"
              step="any"
              defaultValue={habit?.numericThreshold ?? ""}
              placeholder="p. ej. 5"
            />
          </Field>

          <Field label="Comparación" required>
            <Select name="thresholdComparator" defaultValue={habit?.thresholdComparator ?? "min"}>
              <option value="min">Mínimo (al menos)</option>
              <option value="max">Máximo (como mucho)</option>
            </Select>
          </Field>
        </div>
      )}

      {/* ---- Recurrence (mandatory) ---- */}
      <div className="grid gap-md sm:grid-cols-2">
        <Field label="Veces" htmlFor="h-times" required hint="Repeticiones por periodo">
          <TextInput
            id="h-times"
            name="recurrenceTimes"
            type="number"
            min={1}
            step={1}
            value={times}
            onChange={(e) => setTimes(Math.max(1, Number(e.target.value) || 1))}
            required
          />
        </Field>
        <Field label="Periodo" required>
          <Select
            name="recurrencePeriod"
            value={period}
            onChange={(e) => setPeriod(e.target.value as RecurrencePeriod)}
          >
            <option value="day">por día</option>
            <option value="week">por semana</option>
            <option value="month">por mes</option>
          </Select>
        </Field>
      </div>

      {showThresholdMode && (
        <Field label="Modo de umbral" required hint="Cómo se evalúa el umbral con varias repeticiones">
          <Select name="thresholdMode" defaultValue={habit?.thresholdMode ?? "individual"}>
            <option value="individual">Individual (cada registro cuenta por separado)</option>
            <option value="accumulated">Acumulado (se suma todo el periodo)</option>
          </Select>
        </Field>
      )}

      {showWeekdays && (
        <Field label="Días de la semana" hint="Opcional — si no eliges, se auto-asignan de forma uniforme">
          <div className="flex flex-wrap gap-sm">
            {WEEKDAYS.map((d) => (
              <label
                key={d.value}
                className="flex cursor-pointer items-center gap-xs rounded-lg border border-border bg-surface px-md py-xs text-sm has-[:checked]:border-accent has-[:checked]:bg-accent-soft"
              >
                <input
                  type="checkbox"
                  name="manualWeekdays"
                  value={d.value}
                  defaultChecked={manualSet.has(d.value)}
                  className="accent-[var(--accent)]"
                />
                {d.label}
              </label>
            ))}
          </div>
        </Field>
      )}

      <Field label="Fecha de finalización" htmlFor="h-end" hint="Opcional">
        <TextInput id="h-end" name="endDate" type="date" defaultValue={habit?.endDate ?? ""} />
      </Field>

      {/* ---- Reminder hours ---- */}
      <Field label="Horas de recordatorio" hint="Opcional — se enviará un email si la tarea sigue pendiente">
        <div className="flex flex-col gap-sm">
          {reminderHours.map((hour, index) => (
            <div key={index} className="flex items-center gap-sm">
              <TextInput
                type="time"
                name="reminderHours"
                value={hour}
                onChange={(e) =>
                  setReminderHours((prev) => prev.map((h, i) => (i === index ? e.target.value : h)))
                }
                className="max-w-40"
              />
              <button
                type="button"
                aria-label="Quitar hora"
                onClick={() => setReminderHours((prev) => prev.filter((_, i) => i !== index))}
                className="rounded-full p-xs text-text-secondary hover:bg-surface-sunken hover:text-danger"
              >
                <Icon id="close" size={18} />
              </button>
            </div>
          ))}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            iconLeft="plus"
            onClick={() => setReminderHours((prev) => [...prev, "09:00"])}
          >
            Añadir hora
          </Button>
        </div>
      </Field>

      {state.status === "error" && (
        <Text color="danger" variant="caption">
          {state.message}
        </Text>
      )}

      {state.status === "requires_assignment_confirmation" && (
        <CategoryOverlapDialog
          open
          habitId={state.id}
          proposedDates={state.proposedDates}
          onResolved={() => router.push(`/habito/${state.id}`)}
        />
      )}

      <div className="sticky bottom-0 flex justify-end gap-sm border-t border-border bg-surface py-md">
        <Button type="button" variant="ghost" onClick={() => router.back()} disabled={pending}>
          Cancelar
        </Button>
        <Button type="submit" variant="primary" loading={pending} iconLeft="check">
          {isEdit ? "Guardar cambios" : "Crear hábito"}
        </Button>
      </div>
    </form>
  );
}
