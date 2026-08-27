"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { Text } from "@/components/ui/Text";
import { cn } from "@/lib/cn";
import { playStreakBreakSound, playStreakIncreaseSound } from "@/lib/audio";

export interface StreakBadgeProps {
  /** Number of consecutive fulfilled periods (requirement 8bis.3). */
  streak: number;
  /** Larger presentation for the habit detail header. @default false */
  large?: boolean;
  className?: string;
}

/** How long the grow/fade reward animation runs before resetting (matches --duration-slow). */
const ANIMATION_MS = 400;

/**
 * Streak indicator: a flame icon + the consecutive-period count (requirement 8bis.3).
 * A zero streak is dimmed so active streaks stand out "at a glance" (requirement 8bis.5).
 *
 * This component is ALSO the single home of reward moments 3 & 4 (requirement 8bis.4). The
 * streak value comes straight from the centralized compliance/streak module, so watching it
 * change here fires the celebration exactly when the streak TRULY changes — never faked:
 *  - streak increased → flame grows/intensifies + bright ascending "ding" (moment 3).
 *  - streak decreased/broken → flame fades softly + gentle descending pair (moment 4).
 *
 * Because Server Components re-render this in place after a mutation (router.refresh /
 * revalidatePath), the instance persists and the prop transition is observed reliably. The
 * first render never animates (nothing changed yet).
 */
export function StreakBadge({ streak, large = false, className }: StreakBadgeProps) {
  const active = streak > 0;
  const prevStreak = useRef(streak);
  const [effect, setEffect] = useState<"grow" | "fade" | null>(null);

  useEffect(() => {
    const previous = prevStreak.current;
    if (streak === previous) return;
    if (streak > previous) {
      setEffect("grow");
      playStreakIncreaseSound();
    } else {
      // Any decrease (including dropping to 0) is a "broken/reduced streak": soft, not punitive.
      setEffect("fade");
      playStreakBreakSound();
    }
    prevStreak.current = streak;
    const timer = setTimeout(() => setEffect(null), ANIMATION_MS);
    return () => clearTimeout(timer);
  }, [streak]);

  return (
    <span
      className={cn("inline-flex items-center gap-xs", !active && "opacity-40", className)}
      title={`Racha: ${streak}`}
    >
      <Icon
        id="fire"
        size={large ? 32 : 20}
        className={cn(
          active ? "text-warning" : "text-text-secondary",
          effect === "grow" && "animate-streak-grow",
          effect === "fade" && "animate-streak-fade",
        )}
      />
      <Text
        variant={large ? "numeric-large" : "caption"}
        color={active ? "primary" : "secondary"}
      >
        {streak}
      </Text>
    </span>
  );
}
