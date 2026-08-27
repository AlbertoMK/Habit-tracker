/**
 * Reminder logic (requirement 4.2).
 *
 * Each habit may carry an optional array of "HH:MM" reminder times. When a reminder time has
 * been reached for TODAY and the habit's task for today has not yet been completed, a reminder
 * email is sent for that habit.
 *
 * There is no internal scheduler (requirement 4.3): an external OS cron job calls the
 * `POST /api/reminders/check` endpoint periodically (e.g. every 5–15 min). This module exposes
 * the pure decision logic ({@link isReminderDue}) plus the DB-backed driver
 * ({@link sendDueReminders}) that the endpoint invokes.
 *
 * Idempotency note: as specified, a reminder is "due" whenever any configured time has passed
 * today and the task is still pending, so with a short cron interval the same reminder can be
 * re-sent on each tick until the task is completed. This is intentional per the requirement
 * ("coincide o ya pasó"); persisting a per-day "already sent" flag would require extra storage
 * and is intentionally left out.
 */
import { listActiveHabits } from "../db/repositories/habits";
import { listTasks } from "../db/repositories/tasks";
import { getSettings } from "../db/repositories/settings";
import type { Habit, Task } from "../db/types";
import { toISODate } from "./periods";
import { sendEmail, type SendEmailResult } from "../email/client";
import { renderReminderEmail } from "../email/templates/reminder";

/** Task statuses that still warrant a reminder (a completed task never does). */
const REMINDER_PENDING_STATUS = "pending";

/** Formats a Date as a local "HH:MM" 24h string for comparison against reminder times. */
export function formatClockTime(now: Date): string {
  const hours = String(now.getHours()).padStart(2, "0");
  const minutes = String(now.getMinutes()).padStart(2, "0");
  return `${hours}:${minutes}`;
}

/**
 * Pure decision: is a reminder due given the habit's configured times and the current "HH:MM"?
 * Due when at least one configured time is at or before the current time (lexicographic compare
 * works because "HH:MM" is zero-padded 24h). Empty/null configurations are never due.
 */
export function isReminderDue(reminderHours: readonly string[] | null, currentHHMM: string): boolean {
  if (!reminderHours || reminderHours.length === 0) return false;
  return reminderHours.some((time) => time <= currentHHMM);
}

export interface DueReminder {
  habit: Habit;
  /** Today's pending task that triggered the reminder. */
  task: Task;
}

export interface ReminderRunSummary {
  recipient: string | null;
  /** Active habits inspected. */
  checked: number;
  /** Habits found due for a reminder. */
  due: number;
  /** Reminder emails sent successfully. */
  sent: number;
  /** Reminder emails that failed to send. */
  failed: number;
  /** True when no recipient email is configured, so nothing could be sent. */
  skippedNoRecipient: boolean;
}

/**
 * Finds every active habit that is due for a reminder right now: it has a reminder time that has
 * passed today AND a still-pending task for today. Read-only.
 */
export async function findDueReminders(now: Date = new Date()): Promise<DueReminder[]> {
  const currentHHMM = formatClockTime(now);
  const todayISO = toISODate(now);
  const habits = await listActiveHabits();

  const due: DueReminder[] = [];
  for (const habit of habits) {
    if (!isReminderDue(habit.reminderHours, currentHHMM)) continue;
    // Only remind for a task that exists today and is still pending (not completed/failed).
    const tasks = await listTasks({ habitId: habit.id, from: todayISO, to: todayISO });
    const pendingTask = tasks.find((t) => t.status === REMINDER_PENDING_STATUS);
    if (pendingTask) {
      due.push({ habit, task: pendingTask });
    }
  }
  return due;
}

/**
 * Sends reminder emails for all currently-due habits. Resolves the recipient from Settings
 * (requirement 4.1). When no recipient is configured, it reports that and sends nothing rather
 * than throwing. Each send failure is counted and logged (via the email client) but does not
 * abort the run, so one bad send never blocks the others.
 */
export async function sendDueReminders(now: Date = new Date()): Promise<ReminderRunSummary> {
  const settings = await getSettings();
  const recipient = settings.notificationEmail;
  const habits = await listActiveHabits();
  const dueReminders = await findDueReminders(now);

  const summary: ReminderRunSummary = {
    recipient,
    checked: habits.length,
    due: dueReminders.length,
    sent: 0,
    failed: 0,
    skippedNoRecipient: recipient === null,
  };

  if (!recipient) return summary;

  for (const { habit } of dueReminders) {
    const { subject, html } = renderReminderEmail(habit);
    const result: SendEmailResult = await sendEmail({ to: recipient, subject, html });
    if (result.ok) summary.sent += 1;
    else summary.failed += 1;
  }
  return summary;
}
