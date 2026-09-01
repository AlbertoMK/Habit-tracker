"use server";

/**
 * Server Actions for task interaction (requirements 2, 3.2).
 *
 * - {@link completeTaskAction}: the slider's completion handler. Boolean habits log value=1;
 *   numeric habits log the exact amount entered in the modal. Fulfillment is then recomputed
 *   by the centralized compliance module (requirement 1.4).
 * - {@link failTaskAction}: "No voy a completar esta tarea" — marks the task failed and returns
 *   a reassignment PROPOSAL (requirement 3.2). Reassignment is never automatic: the UI must
 *   confirm it via {@link confirmReassignmentAction}.
 */
import { revalidatePath } from "next/cache";
import { getTaskById, updateTask } from "@/lib/db/repositories/tasks";
import { getHabitById } from "@/lib/db/repositories/habits";
import { createRecord, getRecordById, deleteRecord } from "@/lib/db/repositories/records";
import {
  materializeAssignment,
  planReassignmentForTask,
  type ReassignResult,
} from "@/lib/business/scheduling";
import { BOOLEAN_COMPLETED_VALUE, getHabitPeriodStatus } from "@/lib/business/compliance";
import { fromISODate, toISODate } from "@/lib/business/periods";
import { logger } from "@/lib/logger";
import { recomputeAndPersist, toErrorMessage } from "./helpers";
import { fail, ok, type ActionResult } from "./types";

const TASK_PATHS = ["/hoy", "/objetivos", "/estadisticas"];

function revalidateTaskViews(habitId?: string): void {
  for (const path of TASK_PATHS) revalidatePath(path);
  if (habitId) revalidatePath(`/habito/${habitId}`);
}

export interface CompleteTaskInput {
  taskId?: string;
  habitId?: string;
  dateISO?: string;
  /** Numeric amount (required for numeric habits, ignored for boolean). */
  value?: number;
}

export interface CompleteTaskResult {
  /** Whether the habit's period objective is now fulfilled (drives reward moment 2). */
  fulfilled: boolean;
  /**
   * Whether this completion is what FLIPPED the period into fulfilled (i.e. it was not fulfilled
   * before and is now). Lets the UI fire the "period complete" reward exactly once, on the
   * transition, instead of on every extra completion within an already-met period.
   */
  justFulfilled: boolean;
  /** Whether this individual record met the habit's threshold (numeric → drives reward 5). */
  meetsThreshold: boolean;
}

export async function completeTaskAction(
  input: CompleteTaskInput,
): Promise<ActionResult<CompleteTaskResult>> {
  try {
    let habitId = input.habitId;
    let dateISO = input.dateISO;
    let realTaskId: string | null = null;

    if (input.taskId) {
      if (input.taskId.startsWith("virtual-")) {
        const parts = input.taskId.split("-");
        if (parts.length >= 5) {
          dateISO = parts.slice(-3).join("-");
          habitId = parts.slice(1, -3).join("-");
        }
      } else {
        const dbTask = await getTaskById(input.taskId);
        if (dbTask) {
          habitId = dbTask.habitId;
          dateISO = dbTask.date;
          realTaskId = dbTask.id;
        }
      }
    }

    if (!habitId) return fail("Identificador de hábito no encontrado");
    const targetDateISO: string = dateISO ?? toISODate(new Date());

    const habit = await getHabitById(habitId);
    if (!habit) return fail("El hábito no existe");

    // Guard against a stale UI
    if (habit.status !== "active") {
      return fail("No se puede modificar una tarea de un hábito archivado");
    }

    if (habit.valueType === "numeric") {
      if (input.value === undefined || !Number.isFinite(input.value)) {
        return fail("Introduce una cantidad válida");
      }
    }
    const value = habit.valueType === "numeric" ? input.value! : BOOLEAN_COMPLETED_VALUE;

    const refDate = fromISODate(targetDateISO);
    const before = await getHabitPeriodStatus(habit.id, refDate);
    const wasFulfilled = before?.fulfilled ?? false;

    const record = await createRecord({
      habitId: habit.id,
      taskId: realTaskId,
      date: targetDateISO,
      value,
    });
    const status = await recomputeAndPersist(habit.id, refDate);
    const fulfilled = status?.fulfilled ?? false;

    if (fulfilled && realTaskId) {
      await updateTask(realTaskId, { status: "completed" });
    }
    const recordFlag = status?.recordFlags.find((f) => f.recordId === record.id);
    logger.info("task.completed", { habitId: habit.id, dateISO: targetDateISO, value });
    revalidateTaskViews(habit.id);
    return ok({
      fulfilled,
      justFulfilled: fulfilled && !wasFulfilled,
      meetsThreshold: recordFlag?.meetsThreshold ?? true,
    });
  } catch (error) {
    logger.error("task.complete_failed", {
      taskId: input.taskId,
      error: toErrorMessage(error, "unknown"),
    });
    return fail(toErrorMessage(error, "No se pudo completar la tarea"));
  }
}

export interface FailTaskResult {
  habitId: string;
  failedDate: string;
  /** Reassignment proposal to confirm with the user; null when habit is gone. */
  proposal: ReassignResult | null;
}

export async function failTaskAction(taskId: string): Promise<ActionResult<FailTaskResult>> {
  try {
    const task = await getTaskById(taskId);
    if (!task) return fail("La tarea no existe");
    const habit = await getHabitById(task.habitId);
    if (!habit) return fail("El hábito no existe");

    // Same stale-UI guard as completeTaskAction: reject mutations on archived habits.
    if (habit.status !== "active") {
      return fail("No se puede modificar una tarea de un hábito archivado");
    }

    await updateTask(task.id, { status: "failed" });
    await recomputeAndPersist(habit.id, fromISODate(task.date));

    const proposal = await planReassignmentForTask(habit.id, task.date);
    logger.info("task.failed", { taskId: task.id, habitId: habit.id, proposal: proposal?.status });
    revalidateTaskViews(habit.id);
    return ok({ habitId: habit.id, failedDate: task.date, proposal });
  } catch (error) {
    logger.error("task.fail_failed", { taskId, error: toErrorMessage(error, "unknown") });
    return fail(toErrorMessage(error, "No se pudo marcar la tarea"));
  }
}

export interface ConfirmReassignmentInput {
  habitId: string;
  /** The target date proposed by the algorithm (requirement 3.2). */
  date: string;
}

export async function confirmReassignmentAction(
  input: ConfirmReassignmentInput,
): Promise<ActionResult<undefined>> {
  try {
    await materializeAssignment(input.habitId, [input.date], "manual");
    logger.info("task.reassigned", { habitId: input.habitId, date: input.date });
    revalidateTaskViews(input.habitId);
    return ok(undefined);
  } catch (error) {
    logger.error("task.reassign_failed", {
      habitId: input.habitId,
      error: toErrorMessage(error, "unknown"),
    });
    return fail(toErrorMessage(error, "No se pudo reasignar la tarea"));
  }
}

/** The user declined the reassignment; the task stays failed with no new task created. */
export async function rejectReassignmentAction(
  habitId: string,
): Promise<ActionResult<undefined>> {
  logger.info("task.reassign_rejected", { habitId });
  return ok(undefined);
}

/**
 * Deletes a single record (requirement 1.5: "poder editar todo tipo de entradas... completados
 * pasados"). If the record was the one backing a completed task (taskId set), that task is
 * reverted to "pending" so it doesn't linger marked completed with no supporting record. The
 * habit's period compliance is then recomputed so streaks/affinity/heatmaps stay consistent.
 */
export async function deleteRecordAction(recordId: string): Promise<ActionResult<undefined>> {
  try {
    const record = await getRecordById(recordId);
    if (!record) return fail("El registro no existe");
    const habit = await getHabitById(record.habitId);
    if (!habit) return fail("El hábito no existe");

    await deleteRecord(recordId);

    if (record.taskId) {
      const task = await getTaskById(record.taskId);
      if (task && task.status === "completed") {
        await updateTask(task.id, { status: "pending" });
      }
    }

    await recomputeAndPersist(habit.id, fromISODate(record.date));
    logger.info("record.deleted", { recordId, habitId: habit.id, date: record.date });
    revalidateTaskViews(habit.id);
    return ok(undefined);
  } catch (error) {
    logger.error("record.delete_failed", { recordId, error: toErrorMessage(error, "unknown") });
    return fail(toErrorMessage(error, "No se pudo eliminar el registro"));
  }
}
