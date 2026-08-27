import { Badge } from "@/components/ui/Badge";
import type { HabitPeriodStatus } from "@/lib/business/compliance";
import { progressText, statusDisplay } from "@/lib/ui/status";

export interface HabitStatusBadgeProps {
  status: HabitPeriodStatus | null;
  /** Append the "X/Y" progress after the label. @default false */
  withProgress?: boolean;
}

/**
 * Period-status pill derived from the compliance module (requirement 1.4), colour-coded so the
 * state reads before the text (requirement 8bis.5).
 */
export function HabitStatusBadge({ status, withProgress = false }: HabitStatusBadgeProps) {
  const display = statusDisplay(status);
  const progress = withProgress ? progressText(status) : "";
  return (
    <Badge tone={display.tone} icon={display.icon}>
      {display.label}
      {progress ? ` · ${progress}` : ""}
    </Badge>
  );
}
