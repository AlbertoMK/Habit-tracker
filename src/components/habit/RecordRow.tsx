"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/Card";
import { Text } from "@/components/ui/Text";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "./ConfirmDialog";
import { deleteRecordAction } from "@/lib/actions/tasks";
import { formatLongDate } from "@/lib/ui/dates";
import type { Habit, HabitRecord } from "@/lib/db/types";

export interface RecordRowProps {
  record: HabitRecord;
  habit: Habit;
}

/**
 * A single row in the habit detail's "Registros recientes" list. Exposes the delete action
 * (requirement 1.5: editing/removing past records) with a confirmation dialog, since deleting a
 * record is destructive and also reverts its backing task to pending if it had one.
 */
export function RecordRow({ record, habit }: RecordRowProps) {
  const router = useRouter();
  const [confirmOpen, setConfirmOpen] = useState(false);

  return (
    <>
      <Card padding="sm" className="flex items-center justify-between gap-sm">
        <Text variant="body" className="capitalize">
          {formatLongDate(record.date)}
        </Text>
        <div className="flex items-center gap-sm">
          {habit.valueType === "numeric" && (
            <Text variant="caption" color="secondary">
              {record.value}
              {habit.numericUnit ? ` ${habit.numericUnit}` : ""}
            </Text>
          )}
          <Badge tone={record.meetsThreshold ? "success" : "danger"} icon={record.meetsThreshold ? "check" : "close"}>
            {record.meetsThreshold ? "Logrado" : "No logrado"}
          </Badge>
          {!record.countedInPeriod && <Badge tone="neutral">Excedente</Badge>}
          <Button
            variant="ghost"
            size="sm"
            iconLeft="trash"
            aria-label="Eliminar registro"
            onClick={() => setConfirmOpen(true)}
          />
        </div>
      </Card>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Eliminar registro"
        confirmLabel="Eliminar"
        danger
        onConfirm={async () => {
          const result = await deleteRecordAction(record.id);
          if (result.ok) router.refresh();
          return result;
        }}
      >
        <Text variant="body">
          Se eliminará el registro del {formatLongDate(record.date)}
          {habit.valueType === "numeric" ? ` (${record.value}${habit.numericUnit ? ` ${habit.numericUnit}` : ""})` : ""}.
          Si estaba asociado a una tarea completada, esa tarea volverá a quedar pendiente. Esta acción no se puede
          deshacer.
        </Text>
      </ConfirmDialog>
    </>
  );
}
