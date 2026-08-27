"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { Text } from "@/components/ui/Text";
import { cn } from "@/lib/cn";
import type { IconId } from "@/lib/icons";
import type { Habit } from "@/lib/db/types";
import { ConfirmDialog } from "./ConfirmDialog";
import { NumericValueModal, type NumericSubmitResult } from "./NumericValueModal";
import { ReassignmentModal } from "./ReassignmentModal";
import { CategoryOverlapDialog } from "./CategoryOverlapDialog";
import {
  archiveHabitAction,
  deleteHabitAction,
  logFreeEntryAction,
  reactivateHabitAction,
} from "@/lib/actions/habits";
import { failTaskAction, type FailTaskResult } from "@/lib/actions/tasks";
import { playPeriodCompleteSound, playTaskCompleteSound } from "@/lib/audio";

export interface HabitActionsMenuProps {
  habit: Habit;
  /** When rendered on a task card, enables "No voy a completar" for that pending task. */
  taskId?: string;
  taskPending?: boolean;
  /** ISO date the (optional) free entry / task applies to. Defaults to today server-side. */
  dateISO?: string;
  /** Alignment of the dropdown. @default "right" */
  align?: "left" | "right";
}

interface MenuItem {
  key: string;
  label: string;
  icon: IconId;
  danger?: boolean;
  onSelect: () => void;
}

/**
 * Contextual actions menu for a habit (requirement 8bis.2 — every action available from any
 * card showing the habit, without navigating to its detail first). Exposes: log a free entry,
 * "no voy a completar" (with the reassignment flow), edit, archive/reactivate and delete.
 * All destructive actions confirm first; failures are surfaced inline via the dialogs.
 */
export function HabitActionsMenu({
  habit,
  taskId,
  taskPending = false,
  dateISO,
  align = "right",
}: HabitActionsMenuProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [freeEntryOpen, setFreeEntryOpen] = useState(false);
  const [reassign, setReassign] = useState<FailTaskResult | null>(null);
  const [overlap, setOverlap] = useState<{ habitId: string; proposedDates: string[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  const isArchived = habit.status === "archived";

  async function handleFreeEntryBoolean() {
    setError(null);
    // Boolean habits ignore the value; the Server Action records the completed value.
    const result = await logFreeEntryAction({ habitId: habit.id, dateISO });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    // Moment 1 (task/entry complete) + moment 2 if this entry closed the period.
    playTaskCompleteSound();
    if (result.data.justFulfilled) playPeriodCompleteSound();
    router.refresh();
  }

  async function submitFreeEntryNumeric(value: number): Promise<NumericSubmitResult> {
    const result = await logFreeEntryAction({ habitId: habit.id, value, dateISO });
    if (!result.ok) return { error: result.error, meetsThreshold: false };
    // Moment 2 if the period just closed (moment 5 chime is played by the modal on threshold).
    if (result.data.justFulfilled) playPeriodCompleteSound();
    router.refresh();
    return { error: null, meetsThreshold: result.data.meetsThreshold };
  }

  async function handleFail() {
    setError(null);
    if (!taskId) return;
    const result = await failTaskAction(taskId);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.refresh();
    // Open the reassignment prompt when the algorithm proposes (or explains) a move.
    if (result.data.proposal && result.data.proposal.status !== "not_applicable") {
      setReassign(result.data);
    }
  }

  const items: MenuItem[] = [];
  if (!isArchived) {
    items.push({
      key: "free",
      label: "Registrar entrada libre",
      icon: "plus",
      onSelect: () => {
        setOpen(false);
        if (habit.valueType === "numeric") setFreeEntryOpen(true);
        else handleFreeEntryBoolean();
      },
    });
    if (taskId && taskPending) {
      items.push({
        key: "fail",
        label: "No voy a completar esta tarea",
        icon: "close",
        onSelect: () => {
          setOpen(false);
          handleFail();
        },
      });
    }
    items.push({
      key: "edit",
      label: "Editar hábito",
      icon: "pencil",
      onSelect: () => {
        setOpen(false);
        router.push(`/habito/${habit.id}/editar`);
      },
    });
    items.push({
      key: "archive",
      label: "Archivar",
      icon: "archive",
      onSelect: () => {
        setOpen(false);
        setConfirmArchive(true);
      },
    });
  } else {
    items.push({
      key: "reactivate",
      label: "Reactivar",
      icon: "refresh",
      onSelect: () => {
        setOpen(false);
        reactivateHabitAction(habit.id).then((r) => {
          if (!r.ok) {
            setError(r.error);
            return;
          }
          // Requirement 3.1: if reactivation can't avoid a category overlap, confirm once.
          if (r.data.requiresConfirmation) {
            setOverlap({ habitId: r.data.habitId, proposedDates: r.data.proposedDates });
          } else {
            router.refresh();
          }
        });
      },
    });
  }
  items.push({
    key: "delete",
    label: "Eliminar",
    icon: "trash",
    danger: true,
    onSelect: () => {
      setOpen(false);
      setConfirmDelete(true);
    },
  });

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-label="Acciones del hábito"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="rounded-full p-xs text-text-secondary transition-colors hover:bg-surface-sunken hover:text-text-primary focus-visible:outline-2 focus-visible:outline-accent"
      >
        <Icon id="ellipsis" size={20} />
      </button>

      {open && (
        <div
          role="menu"
          className={cn(
            "absolute z-20 mt-xs min-w-56 rounded-lg border border-border bg-surface-elevated p-xs shadow-lg",
            align === "right" ? "right-0" : "left-0",
          )}
          style={{ animation: "token-modal-in var(--duration-fast) var(--ease-out-soft)" }}
        >
          {items.map((item) => (
            <button
              key={item.key}
              type="button"
              role="menuitem"
              onClick={item.onSelect}
              className={cn(
                "flex w-full items-center gap-sm rounded-md px-sm py-xs text-left transition-colors hover:bg-surface-sunken",
                item.danger ? "text-danger" : "text-text-primary",
              )}
            >
              <Icon id={item.icon} size={18} />
              <span className="text-sm font-medium">{item.label}</span>
            </button>
          ))}
        </div>
      )}

      {error && (
        <Text color="danger" variant="caption" className="absolute right-0 mt-xs whitespace-nowrap">
          {error}
        </Text>
      )}

      <ConfirmDialog
        open={confirmArchive}
        onClose={() => setConfirmArchive(false)}
        title="Archivar hábito"
        confirmLabel="Archivar"
        onConfirm={async () => {
          const r = await archiveHabitAction(habit.id);
          if (r.ok) router.refresh();
          return r;
        }}
      >
        <Text color="secondary">
          «{habit.title}» dejará de planificarse y no aparecerá en Hoy, pero se conserva todo su
          histórico. Podrás reactivarlo cuando quieras.
        </Text>
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Eliminar hábito"
        confirmLabel="Eliminar definitivamente"
        danger
        onConfirm={async () => {
          const r = await deleteHabitAction(habit.id);
          if (r.ok) router.refresh();
          return r;
        }}
      >
        <Text color="secondary">
          Se eliminarán «{habit.title}» y <strong>todos</strong> sus registros y tareas. Esta
          acción es irreversible.
        </Text>
      </ConfirmDialog>

      {habit.valueType === "numeric" && (
        <NumericValueModal
          open={freeEntryOpen}
          onClose={() => setFreeEntryOpen(false)}
          title={`Entrada libre · ${habit.title}`}
          unit={habit.numericUnit}
          threshold={habit.numericThreshold}
          comparator={habit.thresholdComparator}
          submitLabel="Registrar"
          onSubmit={submitFreeEntryNumeric}
        />
      )}

      <ReassignmentModal
        open={reassign !== null}
        onClose={() => setReassign(null)}
        habitId={reassign?.habitId ?? habit.id}
        proposal={reassign?.proposal ?? null}
      />

      {overlap && (
        <CategoryOverlapDialog
          open
          habitId={overlap.habitId}
          proposedDates={overlap.proposedDates}
          onResolved={() => {
            setOverlap(null);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
