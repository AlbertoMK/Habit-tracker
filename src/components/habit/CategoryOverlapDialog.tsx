"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import {
  confirmAutoAssignmentAction,
  rejectAutoAssignmentAction,
} from "@/lib/actions/habits";

export interface CategoryOverlapDialogProps {
  open: boolean;
  habitId: string;
  /** Best uniform distribution to apply if the user accepts the overlap. */
  proposedDates: string[];
  /**
   * Called once the user has resolved the dialog (either applied the distribution or declined).
   * The parent decides where to navigate next.
   */
  onResolved: () => void;
}

/**
 * One-time category-overlap confirmation (requirement 3.1).
 *
 * Shown when the initial auto-assignment cannot place the habit's repetitions without colliding
 * with another habit of the same category this period. Per the anti-loop rule the user is asked
 * EXACTLY ONCE:
 *  - "Continuar igualmente" → applies the best uniform distribution (with overlap).
 *  - "Asignaré manualmente" → creates NO auto-assignment and shows a notice to assign days by
 *    hand.
 *
 * Mirrors the two-phase pattern of {@link ReassignmentModal} (question → informational notice).
 */
export function CategoryOverlapDialog({
  open,
  habitId,
  proposedDates,
  onResolved,
}: CategoryOverlapDialogProps) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<"ask" | "declined">("ask");

  async function confirm() {
    setPending(true);
    setError(null);
    const result = await confirmAutoAssignmentAction(habitId, proposedDates);
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onResolved();
  }

  async function decline() {
    setPending(true);
    // No auto-assignment is created; just acknowledge server-side and switch to the notice.
    await rejectAutoAssignmentAction(habitId);
    setPending(false);
    setPhase("declined");
  }

  return (
    <Modal
      open={open}
      onClose={pending ? () => undefined : onResolved}
      title="Solapamiento de categoría"
      hideCloseButton
      footer={
        phase === "ask" ? (
          <>
            <Button variant="ghost" onClick={decline} disabled={pending}>
              Asignaré manualmente
            </Button>
            <Button variant="primary" loading={pending} onClick={confirm} iconLeft="check">
              Continuar igualmente
            </Button>
          </>
        ) : (
          <Button variant="primary" onClick={onResolved}>
            Entendido
          </Button>
        )
      }
    >
      {phase === "ask" ? (
        <Text color="secondary">
          No es posible evitar solapamiento de categoría este periodo. ¿Continuar igualmente con
          la mejor distribución uniforme posible?
        </Text>
      ) : (
        <Text color="secondary">
          No se ha creado ninguna asignación automática. Asigna manualmente los días de este
          hábito desde su calendario cuando quieras.
        </Text>
      )}
      {error && (
        <Text color="danger" variant="caption" className="mt-md block">
          {error}
        </Text>
      )}
    </Modal>
  );
}
