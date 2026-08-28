"use client";

import { useState, useEffect } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import type { Habit } from "@/lib/db/types";
import { toISODate } from "@/lib/business/periods";

export interface ManualEntryModalProps {
  open: boolean;
  onClose: () => void;
  habit: Habit;
  defaultDateISO?: string;
  onSubmit: (dateISO: string, value?: number) => Promise<{ error: string | null }>;
}

export function ManualEntryModal({
  open,
  onClose,
  habit,
  defaultDateISO,
  onSubmit,
}: ManualEntryModalProps) {
  const todayISO = toISODate(new Date());
  const initialDate = defaultDateISO ?? todayISO;
  const [selectedDate, setSelectedDate] = useState<string>(initialDate);
  const [numericValue, setNumericValue] = useState<string>(
    habit.numericThreshold ? String(habit.numericThreshold) : "1"
  );
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setSelectedDate(defaultDateISO ?? todayISO);
      setError(null);
      setSubmitting(false);
    }
  }, [open, defaultDateISO, todayISO]);

  const isNumeric = habit.valueType === "numeric";

  async function handleQuickToday() {
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    const val = isNumeric ? Number(numericValue) : undefined;
    const res = await onSubmit(todayISO, val);
    setSubmitting(false);
    if (res.error) {
      setError(res.error);
    } else {
      onClose();
    }
  }

  async function handleCustomSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    if (!selectedDate) {
      setError("Selecciona una fecha válida");
      return;
    }
    setSubmitting(true);
    const val = isNumeric ? Number(numericValue) : undefined;
    const res = await onSubmit(selectedDate, val);
    setSubmitting(false);
    if (res.error) {
      setError(res.error);
    } else {
      onClose();
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Añadir entrada manual">
      <div className="flex flex-col gap-md">
        <Text variant="body" color="secondary">
          Hábito: <strong>«{habit.title}»</strong>
        </Text>

        {isNumeric && (
          <div className="flex flex-col gap-xs">
            <label className="text-xs font-semibold text-text-secondary">
              Cantidad {habit.numericUnit ? `(${habit.numericUnit})` : ""}
            </label>
            <input
              type="number"
              step="any"
              value={numericValue}
              onChange={(e) => setNumericValue(e.target.value)}
              className="w-full rounded-lg border border-border bg-surface-sunken px-md py-sm text-sm text-text-primary focus:border-accent focus:outline-none"
            />
          </div>
        )}

        {/* Option 1: Quick Today Button */}
        <div className="rounded-xl border border-border bg-surface-sunken p-md flex flex-col gap-sm">
          <Text variant="caption" color="secondary" className="font-semibold">
            ¿Registrar en el día de hoy ({todayISO})?
          </Text>
          <Button
            type="button"
            variant="primary"
            disabled={submitting}
            iconLeft="calendar"
            onClick={handleQuickToday}
            className="w-full justify-center"
          >
            Registrar para HOY
          </Button>
        </div>

        {/* Option 2: Date Selector */}
        <form onSubmit={handleCustomSubmit} className="flex flex-col gap-sm border-t border-border pt-md">
          <label className="text-xs font-semibold text-text-secondary">
            O elige otra fecha en el calendario:
          </label>
          <input
            type="date"
            max={todayISO}
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="w-full rounded-lg border border-border bg-surface-sunken px-md py-sm text-sm text-text-primary focus:border-accent focus:outline-none"
          />
          {error && (
            <Text color="danger" variant="caption">
              {error}
            </Text>
          )}
          <div className="flex justify-end gap-sm mt-xs">
            <Button type="button" variant="secondary" onClick={onClose} disabled={submitting}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" disabled={submitting}>
              Registrar fecha elegida
            </Button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
