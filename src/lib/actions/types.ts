/**
 * Shared result/state types for Server Actions.
 *
 * Two shapes are used depending on the call site:
 *  - {@link FormState} is designed for React 19's `useActionState` (form-bound actions):
 *    it always carries a discriminated `status` plus optional field-level errors so forms
 *    can render inline validation.
 *  - {@link ActionResult} is for imperatively-invoked actions (slider complete, menu actions)
 *    that return data the caller reacts to (e.g. a reassignment proposal).
 */

export interface FieldErrors {
  [field: string]: string;
}

export type FormState =
  | { status: "idle" }
  | { status: "success"; message?: string; id?: string }
  | {
      /**
       * The habit was created/updated, but its initial auto-assignment could not avoid a
       * same-category overlap (requirement 3.1). The UI must ask the user ONCE whether to apply
       * the best uniform distribution anyway (see the category-overlap dialog); nothing has been
       * materialized yet.
       */
      status: "requires_assignment_confirmation";
      id: string;
      proposedDates: string[];
      message?: string;
    }
  | { status: "error"; message: string; fieldErrors?: FieldErrors };

export const IDLE_FORM_STATE: FormState = { status: "idle" };

export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export function ok<T>(data: T): ActionResult<T> {
  return { ok: true, data };
}

export function fail(error: string): ActionResult<never> {
  return { ok: false, error };
}
