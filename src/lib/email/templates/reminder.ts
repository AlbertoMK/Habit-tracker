/**
 * Reminder email template (requirement 4.2).
 *
 * Renders the HTML for a single-habit reminder: the habit's representative emoji, its title, a
 * short motivational line, and (when present) the habit's own quote. Pure and deterministic —
 * it takes a habit and returns `{ subject, html }`, so it is unit-testable without SMTP.
 */
import type { Habit } from "../../db/types";
import { emojiForIcon } from "../emoji";
import { escapeHtml, wrapEmail } from "./layout";

/** A few short, upbeat nudges. Chosen deterministically from the habit id so it is stable. */
const MOTIVATIONAL_LINES = [
  "¡Un pequeño paso hoy, un gran hábito mañana!",
  "Todavía estás a tiempo de completarlo hoy 💪",
  "Tu yo del futuro te lo agradecerá.",
  "La constancia es lo que marca la diferencia.",
  "¡Vamos, que esto ya casi lo tienes!",
] as const;

/** Deterministically picks a motivational line based on the habit id (stable across renders). */
function pickMotivation(habitId: string): string {
  let sum = 0;
  for (let i = 0; i < habitId.length; i++) sum += habitId.charCodeAt(i);
  return MOTIVATIONAL_LINES[sum % MOTIVATIONAL_LINES.length];
}

export interface RenderedEmail {
  subject: string;
  html: string;
}

/** Renders the reminder email for a habit with a pending task today. */
export function renderReminderEmail(habit: Habit): RenderedEmail {
  const emoji = emojiForIcon(habit.iconId);
  const title = escapeHtml(habit.title);
  const motivation = escapeHtml(pickMotivation(habit.id));
  const quoteBlock = habit.quote
    ? `<p style="margin:16px 0 0;font-style:italic;color:#6b7280;">“${escapeHtml(habit.quote)}”</p>`
    : "";

  const body = `
    <div style="text-align:center;">
      <div style="font-size:56px;line-height:1;margin-bottom:8px;">${emoji}</div>
      <h1 style="margin:0 0 8px;font-size:22px;color:#111827;">Recordatorio: ${title}</h1>
      <p style="margin:0;font-size:16px;color:#374151;">Aún tienes pendiente <strong>${title}</strong> hoy.</p>
      <p style="margin:12px 0 0;font-size:15px;color:#22c55e;font-weight:600;">${motivation}</p>
      ${quoteBlock}
    </div>
  `;

  return {
    subject: `⏰ Recordatorio: ${habit.title}`,
    html: wrapEmail(`Recordatorio: ${habit.title}`, body),
  };
}
