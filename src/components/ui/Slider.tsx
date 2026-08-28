"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { Icon } from "./Icon";
import { cn } from "@/lib/cn";

export interface SliderProps {
  /** Text shown inside the track (e.g. "Desliza para completar"). */
  label: string;
  /** Fired once when the user slides past the completion threshold. Can return false/Promise<false> to reset to origin. */
  onComplete: () => Promise<boolean | void> | boolean | void;
  /**
   * Fraction of the track (0–1) the handle must pass to count as complete.
   * @default 0.9
   */
  completeThreshold?: number;
  /** Start already completed (e.g. a task done earlier today). @default false */
  defaultCompleted?: boolean;
  /** Disable interaction. @default false */
  disabled?: boolean;
  /** Keyboard step per Arrow key press (0–1). @default 0.15 */
  keyboardStep?: number;
  className?: string;
}

/** Diameter of the draggable handle, in px. Kept in JS to compute drag math. */
const HANDLE_SIZE = 48;

/**
 * Slide-to-complete control — the signature interaction of the app.
 *
 * The user drags the circular handle from left to right; a coloured fill grows
 * behind it. Passing `completeThreshold` snaps the fill to 100%, shifts the
 * colour from accent → success and morphs the handle into a check — the element
 * itself animates (no overlaid effects). Below the threshold, releasing springs
 * the handle back to the start.
 *
 * Works with mouse and touch via unified Pointer Events, and has a simple
 * keyboard fallback (Arrow/Home/End to move, Enter/Space to complete).
 *
 * @example <Slider label="Desliza para completar" onComplete={markDone} />
 */
export function Slider({
  label,
  onComplete,
  completeThreshold = 0.9,
  defaultCompleted = false,
  disabled = false,
  keyboardStep = 0.15,
  className,
}: SliderProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  // Progress 0..1 of the handle along the track (drag position).
  const [progress, setProgress] = useState(defaultCompleted ? 1 : 0);
  const [completed, setCompleted] = useState(defaultCompleted);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    setCompleted(defaultCompleted);
    if (!defaultCompleted) {
      setProgress(0);
    }
  }, [defaultCompleted]);

  const isLocked = disabled || completed;

  /**
   * Convert an absolute pointer X coordinate into a 0..1 progress value.
   * The usable travel is the track width minus the handle width, because the
   * handle's left edge can only move within that range while staying inside.
   */
  const progressFromClientX = useCallback((clientX: number): number => {
    const track = trackRef.current;
    if (!track) return 0;
    const rect = track.getBoundingClientRect();
    const travel = rect.width - HANDLE_SIZE;
    if (travel <= 0) return 0;
    // Offset by half a handle so the handle centres under the pointer.
    const x = clientX - rect.left - HANDLE_SIZE / 2;
    return Math.min(1, Math.max(0, x / travel));
  }, []);

  /** Commit a completion: fire callback; lock if fulfilled or hold for 1s and animate back to origin if target not yet reached. */
  const complete = useCallback(async () => {
    setProgress(1);
    try {
      const result = await onComplete();
      if (result === false) {
        // Habit target is not yet fully met (e.g. 1/3 or 2/3).
        // Hold filled at 100% for 1 second to confirm registration, then animate back to origin (0)
        setTimeout(() => {
          setProgress(0);
          setCompleted(false);
        }, 1000);
      } else {
        // Target fully met (3/3). Lock at 100% green!
        setCompleted(true);
      }
    } catch {
      setTimeout(() => {
        setProgress(0);
        setCompleted(false);
      }, 1000);
    }
  }, [onComplete]);

  const handlePointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (isLocked) return;
      // Capture the pointer so moves continue to fire even if it leaves the
      // handle (essential for a smooth drag on both touch and mouse).
      e.currentTarget.setPointerCapture(e.pointerId);
      setDragging(true);
      setProgress(progressFromClientX(e.clientX));
    },
    [isLocked, progressFromClientX],
  );

  const handlePointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (!dragging || isLocked) return;
      setProgress(progressFromClientX(e.clientX));
    },
    [dragging, isLocked, progressFromClientX],
  );

  const handlePointerUp = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (!dragging) return;
      e.currentTarget.releasePointerCapture(e.pointerId);
      setDragging(false);
      if (progress >= completeThreshold) {
        complete();
      } else {
        // Spring back to the start (the transition handles the animation).
        setProgress(0);
      }
    },
    [dragging, progress, completeThreshold, complete],
  );

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLDivElement>) => {
      if (isLocked) return;
      switch (e.key) {
        case "ArrowRight":
        case "ArrowUp":
          e.preventDefault();
          setProgress((p) => Math.min(1, p + keyboardStep));
          break;
        case "ArrowLeft":
        case "ArrowDown":
          e.preventDefault();
          setProgress((p) => Math.max(0, p - keyboardStep));
          break;
        case "Home":
          e.preventDefault();
          setProgress(0);
          break;
        case "End":
        case "Enter":
        case " ":
          e.preventDefault();
          complete();
          break;
      }
    },
    [isLocked, keyboardStep, complete],
  );

  // While dragging we disable transitions so the handle tracks the finger 1:1;
  // on release/complete we re-enable them for the satisfying snap/spring.
  const motion = dragging ? "none" : "var(--duration-base) var(--ease-out-soft)";

  const fillStyle: CSSProperties = {
    // Fill reaches under the handle: handle travel + one handle width.
    width: `calc(${progress} * (100% - ${HANDLE_SIZE}px) + ${HANDLE_SIZE}px)`,
    transition: `width ${motion}, background-color var(--duration-base) var(--ease-out-soft)`,
  };

  const handleStyle: CSSProperties = {
    width: HANDLE_SIZE,
    height: HANDLE_SIZE,
    left: `calc(${progress} * (100% - ${HANDLE_SIZE}px))`,
    transition: `left ${motion}, background-color var(--duration-base) var(--ease-out-soft)`,
  };

  return (
    <div
      ref={trackRef}
      role="slider"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress * 100)}
      aria-disabled={isLocked || undefined}
      tabIndex={isLocked ? -1 : 0}
      onKeyDown={handleKeyDown}
      className={cn(
        "relative flex items-center overflow-hidden rounded-full border border-border select-none",
        "bg-surface-sunken focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
        isLocked ? "cursor-default" : "cursor-grab",
        // On completion the whole control does a subtle pop (element-based feedback).
        completed && "animate-[token-pop_0.4s_var(--ease-bounce)]",
        className,
      )}
      style={{ height: HANDLE_SIZE, touchAction: "none" }}
    >
      {/* Growing coloured fill. Accent while progressing, success once complete. */}
      <div
        aria-hidden
        className={cn(
          "absolute inset-y-0 left-0 rounded-full",
          completed ? "bg-success" : "bg-accent",
        )}
        style={fillStyle}
      />

      {/* Centred label; fades out as the fill covers it. */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 flex items-center justify-center px-xl text-sm font-bold text-text-secondary"
        style={{ opacity: completed ? 0 : 1 - progress, transition: "opacity var(--duration-fast)" }}
      >
        {label}
      </span>

      {/* Draggable handle. Pointer events unify mouse + touch. Morphs to a check
          on completion. */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={cn(
          "absolute top-0 flex items-center justify-center rounded-full shadow-card",
          "text-text-on-accent",
          completed ? "bg-success" : "bg-accent",
          !isLocked && (dragging ? "cursor-grabbing" : "cursor-grab"),
        )}
        style={handleStyle}
      >
        <Icon id={completed ? "check" : "plus"} size={24} />
      </div>
    </div>
  );
}
