"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import { cn } from "@/lib/cn";
import { playThresholdReachedSound } from "@/lib/audio";

/** Result the parent returns from a submit, so the modal can react to the threshold outcome. */
export interface NumericSubmitResult {
  /** Inline error to display, or null on success. */
  error: string | null;
  /** Whether the entered amount met the habit's threshold (drives reward moment 5). */
  meetsThreshold: boolean;
}

export interface NumericValueModalProps {
  open: boolean;
  onClose: () => void;
  /** Habit title, shown in the header. */
  title: string;
  /** Unit label (km, minutos, ...). */
  unit: string | null;
  /** Fixed threshold + comparator, shown as guidance. */
  threshold?: number | null;
  comparator?: "min" | "max" | null;
  /** Called with the entered amount; returns the error + whether the threshold was met. */
  onSubmit: (value: number) => Promise<NumericSubmitResult>;
  /** Header verb, e.g. "Completar" or "Registrar". @default "Completar" */
  submitLabel?: string;
}

/** How long the success flash plays before the modal closes itself (reward moment 5). */
const SUCCESS_FLASH_MS = 650;

/**
 * Modal to capture the exact numeric amount when completing a numeric task or logging a free
 * entry (requirement 2 — numeric slider opens a value modal). Validation and submission errors
 * are shown inline; the parent decides what to do on success.
 *
 * Reward moment 5 (requirement 8bis.4): when the confirmed value MEETS the threshold, the value
 * box flashes "success" (colour + scale pulse — the element itself, no overlay) and a rewarded
 * double chime plays, THEN the modal closes. If the value misses the threshold the entry is
 * still recorded but without the celebration.
 */
export function NumericValueModal({
  open,
  onClose,
  title,
  unit,
  threshold,
  comparator,
  onSubmit,
  submitLabel = "Completar",
}: NumericValueModalProps) {
  const [value, setValue] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [succeeded, setSucceeded] = useState(false);

  function reset() {
    setValue("");
    setError(null);
    setPending(false);
    setSucceeded(false);
  }

  async function handleSubmit() {
    if (succeeded) return; // ignore double taps during the success flash
    const parsed = Number(value);
    if (value.trim() === "" || !Number.isFinite(parsed)) {
      setError("Introduce una cantidad válida");
      return;
    }
    setPending(true);
    setError(null);
    const result = await onSubmit(parsed);
    setPending(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    if (result.meetsThreshold) {
      // Reward moment 5: celebrate in-place, then close once the flash has played.
      setSucceeded(true);
      playThresholdReachedSound();
      setTimeout(() => {
        reset();
        onClose();
      }, SUCCESS_FLASH_MS);
      return;
    }
    reset();
    onClose();
  }

  const thresholdHint =
    threshold != null && comparator
      ? comparator === "min"
        ? `Objetivo: al menos ${threshold}${unit ? ` ${unit}` : ""}`
        : `Objetivo: como máximo ${threshold}${unit ? ` ${unit}` : ""}`
      : null;

  return (
    <Modal
      open={open}
      onClose={pending || succeeded ? () => undefined : onClose}
      title={title}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={pending || succeeded}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            onClick={handleSubmit}
            loading={pending}
            disabled={succeeded}
            iconLeft="check"
          >
            {succeeded ? "¡Logrado!" : submitLabel}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-sm">
        {thresholdHint && (
          <Text
            variant="caption"
            color={succeeded ? "success" : "secondary"}
            className={cn(succeeded && "animate-success-flash font-bold")}
          >
            {thresholdHint}
          </Text>
        )}
        <label className="flex flex-col gap-xs">
          <span className="text-sm font-bold text-text-primary">
            Cantidad conseguida{unit ? ` (${unit})` : ""}
          </span>
          <input
            type="number"
            inputMode="decimal"
            step="any"
            value={value}
            autoFocus
            disabled={succeeded}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleSubmit();
            }}
            className={cn(
              "rounded-lg border px-md py-sm text-lg text-text-primary outline-none focus-visible:outline-2 focus-visible:outline-accent",
              succeeded
                ? "animate-success-flash border-success bg-success-soft"
                : "border-border bg-surface",
            )}
          />
        </label>
        {error && (
          <Text color="danger" variant="caption">
            {error}
          </Text>
        )}
      </div>
    </Modal>
  );
}
