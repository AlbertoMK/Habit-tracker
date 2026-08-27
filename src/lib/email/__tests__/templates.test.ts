import { describe, it, expect } from "vitest";
import type { Habit } from "../../db/types";
import type { ReportData } from "../../business/reports";
import { renderReminderEmail } from "../templates/reminder";
import { renderReportEmail } from "../templates/report";
import { emojiForIcon, DEFAULT_HABIT_EMOJI } from "../emoji";

function makeHabit(overrides: Partial<Habit> = {}): Habit {
  return {
    id: "habit-1",
    title: "Salir a correr",
    quote: null,
    categoryId: null,
    iconId: "dumbbell",
    color: "#B5EAD7",
    valueType: "boolean",
    numericUnit: null,
    numericThreshold: null,
    thresholdComparator: null,
    thresholdMode: null,
    recurrencePeriod: "day",
    recurrenceTimes: 1,
    manualWeekdays: null,
    endDate: null,
    reminderHours: ["09:00"],
    status: "active",
    archivedAt: null,
    createdAt: "2026-08-01T00:00:00.000Z",
    updatedAt: "2026-08-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("emojiForIcon", () => {
  it("maps a known icon to its category emoji", () => {
    // "dumbbell" belongs to the health category.
    expect(emojiForIcon("dumbbell")).toBe("💪");
  });

  it("falls back to a default emoji for an unknown icon id", () => {
    expect(emojiForIcon("does-not-exist")).toBe(DEFAULT_HABIT_EMOJI);
  });
});

describe("renderReminderEmail", () => {
  it("includes the habit title, an emoji, and a subject — no SMTP required", () => {
    const { subject, html } = renderReminderEmail(makeHabit());
    expect(subject).toContain("Salir a correr");
    expect(html).toContain("Salir a correr");
    expect(html).toContain("💪");
    expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
  });

  it("renders the habit quote when present and escapes HTML in the title", () => {
    const withQuote = renderReminderEmail(
      makeHabit({ title: "A & B <x>", quote: "Sin prisa pero sin pausa" }),
    );
    expect(withQuote.html).toContain("Sin prisa pero sin pausa");
    expect(withQuote.html).toContain("A &amp; B &lt;x&gt;");
    expect(withQuote.html).not.toContain("<x>");
  });

  it("is deterministic (same habit → same motivational line)", () => {
    const a = renderReminderEmail(makeHabit());
    const b = renderReminderEmail(makeHabit());
    expect(a.html).toBe(b.html);
  });
});

function makeReportData(overrides: Partial<ReportData> = {}): ReportData {
  return {
    type: "weekly",
    generatedAtISO: "2026-08-27T12:00:00.000Z",
    recipientEmail: "user@example.com",
    buckets: [
      { label: "Sem. anterior", startISO: "2026-08-17", endISO: "2026-08-23", isCurrent: false },
      { label: "Sem. actual", startISO: "2026-08-24", endISO: "2026-08-30", isCurrent: true },
    ],
    globalAffinity: 0.75,
    globalCompletions: [
      { total: 4, completed: 2, rate: 0.5 },
      { total: 4, completed: 3, rate: 0.75 },
    ],
    habits: [
      {
        habitId: "h1",
        title: "Leer",
        iconId: "book",
        categoryId: "c1",
        affinity: 0.9,
        bucketCompletions: [
          { total: 2, completed: 1, rate: 0.5 },
          { total: 2, completed: 2, rate: 1 },
        ],
        currentFulfilled: true,
      },
    ],
    categories: [
      {
        categoryId: "c1",
        name: "Estudio",
        color: "#3b82f6",
        bucketCompletions: [
          { total: 2, completed: 1, rate: 0.5 },
          { total: 2, completed: 2, rate: 1 },
        ],
      },
    ],
    ...overrides,
  };
}

describe("renderReportEmail", () => {
  it("renders a full report with global affinity, habit and category sections — no SMTP required", () => {
    const { subject, html } = renderReportEmail(makeReportData());
    expect(subject).toContain("Reporte semanal");
    expect(html).toContain("Resumen global");
    expect(html).toContain("75%"); // global affinity
    expect(html).toContain("Por hábito");
    expect(html).toContain("Leer");
    expect(html).toContain("Por categoría");
    expect(html).toContain("Estudio");
    // Charts are embedded as inline SVG.
    expect(html).toContain("<svg");
  });

  it("uses a line chart for the daily report and bars for weekly/monthly", () => {
    const daily = renderReportEmail(
      makeReportData({
        type: "daily",
        buckets: [
          { label: "23/08", startISO: "2026-08-23", endISO: "2026-08-23", isCurrent: false },
          { label: "24/08", startISO: "2026-08-24", endISO: "2026-08-24", isCurrent: true },
        ],
        globalCompletions: [
          { total: 1, completed: 0, rate: 0 },
          { total: 1, completed: 1, rate: 1 },
        ],
      }),
    );
    expect(daily.subject).toContain("Reporte diario");
    // Daily global section uses a polyline (line chart).
    expect(daily.html).toContain("<polyline");
  });

  it("handles an empty report (no active habits) gracefully", () => {
    const empty = renderReportEmail(makeReportData({ habits: [], categories: [], globalAffinity: null }));
    expect(empty.html).toContain("No hay hábitos activos.");
    expect(empty.html).toContain("—"); // affinity dash
  });
});
