import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { Text } from "@/components/ui/Text";
import { Icon } from "@/components/ui/Icon";
import type { IconId } from "@/lib/icons";
import type { HabitOverview } from "@/lib/server/data";
import { HabitStatusBadge } from "./HabitStatusBadge";
import { StreakBadge } from "./StreakBadge";
import { ProgressBar } from "./ProgressBar";
import { HabitActionsMenu } from "./HabitActionsMenu";
import { TaskSlider } from "./TaskSlider";
import { progressPercent, recurrenceText } from "@/lib/ui/status";
import type { Task } from "@/lib/db/types";

export interface HabitCardProps {
  overview: HabitOverview;
  /** When provided, the card is in "task" mode and renders the completion slider. */
  task?: Task;
  /** ISO date the card's task/entry applies to. */
  dateISO?: string;
  /** Hide the contextual actions menu (rarely needed). @default false */
  hideActions?: boolean;
}

/**
 * The reusable habit card used across Hoy, Objetivos, category detail and search results.
 * It always shows the habit identity (icon + title + recurrence), its period status
 * (colour-coded, requirement 8bis.5), streak, progress, and the contextual actions menu
 * (requirement 8bis.2). In "task" mode it also renders the slide-to-complete control.
 *
 * The whole identity block links to the habit detail, but every action is also reachable
 * in-place via the actions menu, so navigating to the detail is never required.
 */
export function HabitCard({ overview, task, dateISO, hideActions = false }: HabitCardProps) {
  const { habit, category, status, streak } = overview;
  const percent = progressPercent(status);
  const isCompleted = task?.status === "completed";
  const isFailed = task?.status === "failed";

  const progressBarTone =
    status?.fulfilled ? "success" : status?.isClosed ? "danger" : "accent";

  return (
    <Card padding="md" accented={status?.isClosed && !status.fulfilled} className="flex flex-col gap-md">
      <div className="flex items-start gap-md">
        {/* Icon chip in the habit's own accent colour (requirement 1.1): a soft tint of the
            habit colour with a darkened same-hue icon so it stays legible in both themes. */}
        <span
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl"
          style={{
            background: `color-mix(in srgb, ${habit.color} 32%, var(--surface-elevated))`,
            color: `color-mix(in srgb, ${habit.color} 55%, var(--text-primary))`,
            boxShadow: `inset 0 0 0 1.5px color-mix(in srgb, ${habit.color} 55%, transparent)`,
          }}
        >
          <Icon id={habit.iconId as IconId} size={26} />
        </span>

        <div className="min-w-0 flex-1">
          <Link href={`/habito/${habit.id}`} className="block hover:underline">
            <Text variant="title" truncate>
              {habit.title}
            </Text>
          </Link>
          <div className="mt-xs flex flex-wrap items-center gap-x-sm gap-y-xs">
            <Text variant="caption" color="secondary">
              {recurrenceText(habit)}
            </Text>
            {category && (
              <Link href={`/categoria/${category.id}`}>
                <Text variant="caption" color="secondary" className="hover:underline">
                  · {category.name}
                </Text>
              </Link>
            )}
          </div>
        </div>

        <div className="flex items-center gap-sm">
          <StreakBadge streak={streak} />
          {!hideActions && (
            <HabitActionsMenu
              habit={habit}
              taskId={task?.id}
              taskPending={task?.status === "pending"}
              dateISO={dateISO}
            />
          )}
        </div>
      </div>

      {habit.quote && (
        <Text variant="caption" color="secondary" className="italic">
          “{habit.quote}”
        </Text>
      )}

      <div className="flex items-center justify-between gap-md">
        <HabitStatusBadge status={status} withProgress />
      </div>
      <ProgressBar percent={percent} tone={progressBarTone} aria-label={`Progreso de ${habit.title}`} />

      {task && (
        <div className="mt-xs">
          {isFailed ? (
            <Text variant="caption" color="danger">
              Marcada como no completada
            </Text>
          ) : (
            <TaskSlider taskId={task.id} habit={habit} completed={isCompleted} />
          )}
        </div>
      )}
    </Card>
  );
}
