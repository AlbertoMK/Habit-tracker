"use server";

/**
 * Server Actions for habit lifecycle (requirements 1.1, 1.5) plus the initial calendar
 * assignment (requirement 3.1) performed when a habit is created.
 *
 * Form-bound actions (create/update) accept `FormData` and return a {@link FormState} so the
 * forms can use React 19's `useActionState` and render inline errors. Imperative actions
 * (archive/reactivate/delete/free-entry) return an {@link ActionResult}. All mutations
 * `revalidatePath` the affected views so Server Components re-render with fresh data.
 */
import { revalidatePath } from "next/cache";
import { getISODay } from "date-fns";
import {
  createHabit,
  updateHabit,
  archiveHabit,
  reactivateHabit,
  deleteHabit,
  getHabitById,
  type CreateHabitInput,
  type UpdateHabitInput,
} from "@/lib/db/repositories/habits";
import { createRecord } from "@/lib/db/repositories/records";
import {
  materializeAssignment,
  planHabitAutoAssignment,
} from "@/lib/business/scheduling";
import { getPeriodBounds, daysInPeriod, toISODate } from "@/lib/business/periods";
import { BOOLEAN_COMPLETED_VALUE, getHabitPeriodStatus } from "@/lib/business/compliance";
import { logger } from "@/lib/logger";
import { DEFAULT_HABIT_COLOR } from "@/lib/design/palette";
import { recomputeAndPersist, toErrorMessage } from "./helpers";
import { fail, ok, type ActionResult, type FormState } from "./types";

const HABIT_PATHS = ["/hoy", "/objetivos", "/estadisticas"];

function revalidateHabitViews(habitId?: string): void {
  for (const path of HABIT_PATHS) revalidatePath(path);
  if (habitId) {
    revalidatePath(`/habito/${habitId}`);
  }
}

// ------------------------------------------------------------------
// FormData → typed input parsing
// ------------------------------------------------------------------

function str(form: FormData, key: string): string | undefined {
  const v = form.get(key);
  if (typeof v !== "string") return undefined;
  const trimmed = v.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function num(form: FormData, key: string): number | undefined {
  const v = str(form, key);
  if (v === undefined) return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

/** Builds the habit input shape from a submitted form, normalizing optional fields. */
function parseHabitForm(form: FormData): CreateHabitInput {
  const valueType = (str(form, "valueType") ?? "boolean") as CreateHabitInput["valueType"];
  const isNumeric = valueType === "numeric";

  const manualWeekdaysRaw = form
    .getAll("manualWeekdays")
    .map((v) => Number(v))
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= 7);

  const reminderHours = form
    .getAll("reminderHours")
    .map((v) => (typeof v === "string" ? v.trim() : ""))
    .filter((v) => v.length > 0);

  return {
    title: str(form, "title") ?? "",
    quote: str(form, "quote") ?? null,
    categoryId: str(form, "categoryId") ?? null,
    iconId: str(form, "iconId") ?? "",
    color: str(form, "color") ?? DEFAULT_HABIT_COLOR,
    valueType,
    numericUnit: isNumeric ? str(form, "numericUnit") ?? null : null,
    numericThreshold: isNumeric ? num(form, "numericThreshold") ?? null : null,
    thresholdComparator: isNumeric
      ? ((str(form, "thresholdComparator") ?? null) as CreateHabitInput["thresholdComparator"])
      : null,
    thresholdMode: isNumeric
      ? ((str(form, "thresholdMode") ?? null) as CreateHabitInput["thresholdMode"])
      : null,
    recurrencePeriod: (str(form, "recurrencePeriod") ??
      "day") as CreateHabitInput["recurrencePeriod"],
    recurrenceTimes: num(form, "recurrenceTimes") ?? 1,
    manualWeekdays: manualWeekdaysRaw.length > 0 ? manualWeekdaysRaw : null,
    endDate: str(form, "endDate") ?? null,
    reminderHours: reminderHours.length > 0 ? reminderHours : null,
  };
}

// ------------------------------------------------------------------
// Initial assignment (requirement 3.1)
// ------------------------------------------------------------------

/**
 * Outcome of computing a habit's initial assignment for its current period.
 *  - `done`: tasks were materialized (manual weekdays, or a collision-free auto distribution).
 *  - `requires_confirmation`: no category-collision-free distribution exists (requirement 3.1);
 *    NOTHING was materialized. The caller must ask the user once and then either
 *    {@link confirmAutoAssignmentAction} (apply `proposedDates`) or {@link rejectAutoAssignmentAction}.
 */
type InitialAssignmentOutcome =
  | { kind: "done" }
  | { kind: "requires_confirmation"; proposedDates: string[] };

/**
 * Computes and (when unambiguous) materializes the initial tasks for a habit's CURRENT natural
 * period.
 *  - Manual weekdays (week/month): create tasks on the chosen weekdays (from today to period end).
 *  - Otherwise: run the auto-assignment algorithm. A collision-free distribution is materialized
 *    directly; an unavoidable category overlap is returned for one-time user confirmation
 *    (requirement 3.1) WITHOUT materializing anything.
 *
 * Rolling generation of FUTURE periods is a later phase.
 */
async function materializeInitialAssignment(
  habitId: string,
  now: Date = new Date(),
): Promise<InitialAssignmentOutcome> {
  const habit = await getHabitById(habitId);
  if (!habit || habit.status !== "active") return { kind: "done" };

  const bounds = getPeriodBounds(habit.recurrencePeriod, now);
  const todayISO = toISODate(now);
  const fromISO = todayISO > bounds.startISO ? todayISO : bounds.startISO;

  if (habit.recurrencePeriod !== "day" && habit.manualWeekdays && habit.manualWeekdays.length > 0) {
    const chosen = new Set(habit.manualWeekdays);
    const dates = daysInPeriod(bounds).filter((d) => {
      if (d < fromISO) return false;
      if (habit.endDate && d > habit.endDate) return false;
      return chosen.has(getISODay(new Date(`${d}T00:00:00`)));
    });
    await materializeAssignment(habitId, dates, "manual");
    return { kind: "done" };
  }

  const plan = await planHabitAutoAssignment(habitId, now);
  if (!plan) return { kind: "done" };
  if (plan.status === "requires_confirmation") {
    // Anti-loop rule: hand the best uniform proposal back ONCE; do not materialize yet.
    return { kind: "requires_confirmation", proposedDates: plan.proposedDates };
  }
  await materializeAssignment(habitId, plan.dates, "auto");
  return { kind: "done" };
}

// ------------------------------------------------------------------
// Create / update
// ------------------------------------------------------------------

export async function createHabitAction(
  _prevState: FormState,
  form: FormData,
): Promise<FormState> {
  try {
    const input = parseHabitForm(form);
    const habit = await createHabit(input);
    const outcome = await materializeInitialAssignment(habit.id);
    logger.info("habit.created", { habitId: habit.id, title: habit.title });
    revalidateHabitViews(habit.id);
    if (outcome.kind === "requires_confirmation") {
      // Requirement 3.1: ask the user once before applying an overlapping distribution.
      return {
        status: "requires_assignment_confirmation",
        id: habit.id,
        proposedDates: outcome.proposedDates,
        message: "Hábito creado",
      };
    }
    return { status: "success", id: habit.id, message: "Hábito creado" };
  } catch (error) {
    logger.error("habit.create_failed", { error: toErrorMessage(error, "unknown") });
    return { status: "error", message: toErrorMessage(error, "No se pudo crear el hábito") };
  }
}

export async function updateHabitAction(
  _prevState: FormState,
  form: FormData,
): Promise<FormState> {
  const id = str(form, "id");
  if (!id) return { status: "error", message: "Falta el identificador del hábito" };
  try {
    const input = parseHabitForm(form) as UpdateHabitInput;
    const updated = await updateHabit(id, input);
    if (!updated) return { status: "error", message: "El hábito no existe" };
    logger.info("habit.updated", { habitId: id });
    revalidateHabitViews(id);
    return { status: "success", id, message: "Cambios guardados" };
  } catch (error) {
    logger.error("habit.update_failed", { habitId: id, error: toErrorMessage(error, "unknown") });
    return { status: "error", message: toErrorMessage(error, "No se pudo guardar el hábito") };
  }
}

// ------------------------------------------------------------------
// Archive / reactivate / delete (requirement 1.5)
// ------------------------------------------------------------------

export async function archiveHabitAction(id: string): Promise<ActionResult<undefined>> {
  try {
    const result = await archiveHabit(id);
    if (!result) return fail("El hábito no existe");
    logger.info("habit.archived", { habitId: id });
    revalidateHabitViews(id);
    return ok(undefined);
  } catch (error) {
    logger.error("habit.archive_failed", { habitId: id, error: toErrorMessage(error, "unknown") });
    return fail(toErrorMessage(error, "No se pudo archivar el hábito"));
  }
}

/** Result of reactivating a habit: signals whether initial assignment needs confirmation (3.1). */
export interface ReactivateResult {
  habitId: string;
  /** True when the auto-assignment could not avoid a same-category overlap and needs a prompt. */
  requiresConfirmation: boolean;
  /** The best uniform distribution to apply if the user confirms (only when requiresConfirmation). */
  proposedDates: string[];
}

export async function reactivateHabitAction(
  id: string,
): Promise<ActionResult<ReactivateResult>> {
  try {
    const result = await reactivateHabit(id);
    if (!result) return fail("El hábito no existe");
    const outcome = await materializeInitialAssignment(id);
    logger.info("habit.reactivated", { habitId: id });
    revalidateHabitViews(id);
    return ok({
      habitId: id,
      requiresConfirmation: outcome.kind === "requires_confirmation",
      proposedDates: outcome.kind === "requires_confirmation" ? outcome.proposedDates : [],
    });
  } catch (error) {
    logger.error("habit.reactivate_failed", { habitId: id, error: toErrorMessage(error, "unknown") });
    return fail(toErrorMessage(error, "No se pudo reactivar el hábito"));
  }
}

/**
 * Applies the best uniform distribution the user accepted despite an unavoidable same-category
 * overlap (requirement 3.1). Called after the category-overlap dialog is confirmed.
 */
export async function confirmAutoAssignmentAction(
  habitId: string,
  dates: string[],
): Promise<ActionResult<undefined>> {
  try {
    await materializeAssignment(habitId, dates, "auto");
    logger.info("habit.auto_assignment_confirmed", { habitId, count: dates.length });
    revalidateHabitViews(habitId);
    return ok(undefined);
  } catch (error) {
    logger.error("habit.auto_assignment_confirm_failed", {
      habitId,
      error: toErrorMessage(error, "unknown"),
    });
    return fail(toErrorMessage(error, "No se pudo aplicar la asignación"));
  }
}

/**
 * The user declined the overlapping distribution (requirement 3.1): no auto-assignment is
 * created. Tasks must be assigned manually; the UI shows that notice.
 */
export async function rejectAutoAssignmentAction(
  habitId: string,
): Promise<ActionResult<undefined>> {
  logger.info("habit.auto_assignment_rejected", { habitId });
  return ok(undefined);
}

export async function deleteHabitAction(id: string): Promise<ActionResult<undefined>> {
  try {
    await deleteHabit(id);
    logger.info("habit.deleted", { habitId: id });
    revalidateHabitViews(id);
    return ok(undefined);
  } catch (error) {
    logger.error("habit.delete_failed", { habitId: id, error: toErrorMessage(error, "unknown") });
    return fail(toErrorMessage(error, "No se pudo eliminar el hábito"));
  }
}

// ------------------------------------------------------------------
// Free / unplanned entry (requirement 1.3)
// ------------------------------------------------------------------

export interface FreeEntryInput {
  habitId: string;
  /** Numeric amount; for boolean habits this is ignored and stored as the completed value. */
  value?: number;
  /** ISO date the entry applies to. Defaults to today. */
  dateISO?: string;
}

export interface FreeEntryResult {
  /** Whether the habit's period objective is now fulfilled (drives reward moment 2). */
  fulfilled: boolean;
  /** Whether this entry FLIPPED the period into fulfilled (transition false → true). */
  justFulfilled: boolean;
  /** Whether this record met the habit's threshold (numeric → drives reward moment 5). */
  meetsThreshold: boolean;
}

/**
 * Logs a free (unplanned) record for a habit — no planned task required (requirement 1.3).
 * Counts toward the period exactly like a planned-task record. Returns the reward-relevant
 * flags (threshold met, period just fulfilled) so the UI can fire the matching celebration.
 */
export async function logFreeEntryAction(
  input: FreeEntryInput,
): Promise<ActionResult<FreeEntryResult>> {
  try {
    const habit = await getHabitById(input.habitId);
    if (!habit) return fail("El hábito no existe");
    const dateISO = input.dateISO ?? toISODate(new Date());
    const value =
      habit.valueType === "numeric" ? input.value ?? 0 : BOOLEAN_COMPLETED_VALUE;
    if (habit.valueType === "numeric" && (input.value === undefined || !Number.isFinite(input.value))) {
      return fail("Introduce una cantidad válida");
    }
    const refDate = new Date(`${dateISO}T00:00:00`);
    const before = await getHabitPeriodStatus(habit.id, refDate);
    const wasFulfilled = before?.fulfilled ?? false;

    const record = await createRecord({ habitId: habit.id, taskId: null, date: dateISO, value });
    const status = await recomputeAndPersist(habit.id, refDate);
    const recordFlag = status?.recordFlags.find((f) => f.recordId === record.id);
    const fulfilled = status?.fulfilled ?? false;
    logger.info("habit.free_entry", { habitId: habit.id, dateISO, value });
    revalidateHabitViews(habit.id);
    return ok({
      fulfilled,
      justFulfilled: fulfilled && !wasFulfilled,
      meetsThreshold: recordFlag?.meetsThreshold ?? true,
    });
  } catch (error) {
    logger.error("habit.free_entry_failed", {
      habitId: input.habitId,
      error: toErrorMessage(error, "unknown"),
    });
    return fail(toErrorMessage(error, "No se pudo registrar la entrada"));
  }
}
