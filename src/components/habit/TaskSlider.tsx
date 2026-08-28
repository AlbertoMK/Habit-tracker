"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Slider } from "@/components/ui/Slider";
import { Text } from "@/components/ui/Text";
import { cn } from "@/lib/cn";
import { NumericValueModal, type NumericSubmitResult } from "./NumericValueModal";
import { completeTaskAction } from "@/lib/actions/tasks";
import { playPeriodCompleteSound, playTaskCompleteSound } from "@/lib/audio";
import type { Habit } from "@/lib/db/types";

export interface TaskSliderProps {
  taskId: string;
  habit: Pick<
    Habit,
    "title" | "valueType" | "numericUnit" | "numericThreshold" | "thresholdComparator"
  >;
  /** Render as already completed (task done). @default false */
  completed?: boolean;
}

/** Duration of the period-complete celebration on the slider wrapper (matches --duration-slow). */
const CELEBRATE_MS = 400;

/**
 * Slide-to-complete control for a planned task (requirement 2). Boolean habits complete
 * immediately when the slider reaches the end; numeric habits open a modal to capture the
 * exact amount before recording. Errors from the Server Action are surfaced inline.
 *
 * Reward moments (requirement 8bis.4) are wired here:
 *  - Moment 1 (task complete): the soft "pop" sound on every boolean completion (the Slider
 *    itself already animates). Numeric completions use the richer moment-5 chime in the modal
 *    instead, so this path stays silent for them.
 *  - Moment 2 (period complete): when a completion FLIPS the habit's period to fulfilled, the
 *    ascending chime plays and the whole control does a broad celebratory swell.
 */
export function TaskSlider({ taskId, habit, completed = false }: TaskSliderProps) {
  const router = useRouter();
  const [modalOpen, setModalOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [celebrate, setCelebrate] = useState(false);
  const isNumeric = habit.valueType === "numeric";

  /** Fires the "period complete" celebration (sound + swell) once, then clears the class. */
  function celebratePeriod() {
    playPeriodCompleteSound();
    setCelebrate(true);
    setTimeout(() => setCelebrate(false), CELEBRATE_MS);
  }

  async function completeBoolean(): Promise<boolean> {
    setError(null);
    const result = await completeTaskAction({ taskId });
    if (!result.ok) {
      setError(result.error);
      return false;
    }
    // Moment 1: soft pop on task completion.
    playTaskCompleteSound();
    // Moment 2: only when THIS completion closed the period objective.
    if (result.data.justFulfilled) celebratePeriod();
    router.refresh();
    return result.data.fulfilled;
  }

  async function submitNumeric(value: number): Promise<NumericSubmitResult> {
    const result = await completeTaskAction({ taskId, value });
    if (!result.ok) return { error: result.error, meetsThreshold: false };
    // Moment 2: period just fulfilled (moment 5 — the threshold chime — is played by the modal).
    if (result.data.justFulfilled) celebratePeriod();
    router.refresh();
    return { error: null, meetsThreshold: result.data.meetsThreshold };
  }

  return (
    <div className={cn("flex flex-col gap-xs rounded-full", celebrate && "animate-period-complete")}>
      <Slider
        label={completed ? "Completada" : isNumeric ? "Desliza para registrar" : "Desliza para completar"}
        defaultCompleted={completed}
        disabled={completed}
        onComplete={() => {
          if (isNumeric) {
            setModalOpen(true);
            return false;
          }
          return completeBoolean();
        }}
      />
      {error && (
        <Text color="danger" variant="caption">
          {error}
        </Text>
      )}
      {isNumeric && (
        <NumericValueModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          title={habit.title}
          unit={habit.numericUnit}
          threshold={habit.numericThreshold}
          comparator={habit.thresholdComparator}
          onSubmit={submitNumeric}
        />
      )}
    </div>
  );
}
