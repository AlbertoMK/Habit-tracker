"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Text } from "@/components/ui/Text";
import {
  confirmReassignmentAction,
  rejectReassignmentAction,
} from "@/lib/actions/tasks";
import type { ReassignResult } from "@/lib/business/scheduling";
import { formatLongDate } from "@/lib/ui/dates";

export interface ReassignmentModalProps {
  open: boolean;
  onClose: () => void;
  habitId: string;
  proposal: ReassignResult | null;
}

/**
 * After a task is marked "no voy a completar", this modal asks the user to confirm moving the
 * repetition to the day the algorithm selected (requirement 3.2). Reassignment is never
 * automatic — the user always confirms. Handles the three actionable proposal shapes and the
 * "no slot" dead-end (informational only).
 */
export function ReassignmentModal({ open, onClose, habitId, proposal }: ReassignmentModalProps) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!proposal) return null;

  async function confirm(date: string) {
    setPending(true);
    setError(null);
    const result = await confirmReassignmentAction({ habitId, date });
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onClose();
  }

  async function reject() {
    await rejectReassignmentAction(habitId);
    onClose();
  }

  const isNoSlot = proposal.status === "no_slot" || proposal.status === "not_applicable";
  const targetDate =
    proposal.status === "reassign"
      ? proposal.date
      : proposal.status === "requires_category_override"
        ? proposal.candidateDate
        : null;

  return (
    <Modal
      open={open}
      onClose={pending ? () => undefined : onClose}
      title="Reasignar repetición"
      footer={
        isNoSlot ? (
          <Button variant="primary" onClick={onClose}>
            Entendido
          </Button>
        ) : (
          <>
            <Button variant="ghost" onClick={reject} disabled={pending}>
              No, dejar fallida
            </Button>
            <Button
              variant="primary"
              loading={pending}
              onClick={() => targetDate && confirm(targetDate)}
              iconLeft="check"
            >
              Mover repetición
            </Button>
          </>
        )
      }
    >
      {proposal.status === "reassign" && (
        <Text color="secondary">
          Hay un hueco libre. ¿Quieres mover esta repetición al{" "}
          <strong className="text-text-primary">{formatLongDate(proposal.date)}</strong>?
        </Text>
      )}
      {proposal.status === "requires_category_override" && (
        <Text color="secondary">
          No queda ningún día libre sin coincidir con otro hábito de la misma categoría. ¿Mover
          igualmente al{" "}
          <strong className="text-text-primary">{formatLongDate(proposal.candidateDate)}</strong>{" "}
          saltándote esa regla?
        </Text>
      )}
      {proposal.status === "no_slot" && (
        <Text color="secondary">
          No queda ningún día disponible en el periodo actual para reasignar esta repetición. Se
          quedará como fallida por ahora.
        </Text>
      )}
      {proposal.status === "not_applicable" && (
        <Text color="secondary">
          Este hábito es diario, así que no necesita reasignación: cada día tiene su propia
          repetición.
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
