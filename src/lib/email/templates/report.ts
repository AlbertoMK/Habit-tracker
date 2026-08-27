/**
 * Report email template (requirement 4.3).
 *
 * Renders the HTML for the daily / weekly / monthly reports from a {@link ReportData} model,
 * embedding hand-rolled inline SVG charts (see `../charts.ts`). It shows the global summary
 * (affinity + completion comparison), a per-habit breakdown, and a per-category breakdown.
 *
 * Pure and deterministic: given a `ReportData` it returns `{ subject, html }` with no DB or SMTP
 * access, so the whole visual output is unit-testable offline.
 */
import type {
  Completion,
  ComparisonBucket,
  ReportData,
  ReportType,
} from "../../business/reports";
import { emojiForIcon } from "../emoji";
import {
  ratioToPercent,
  renderBarChart,
  renderLineChart,
  renderProgressBar,
  type ChartDatum,
} from "../charts";
import { escapeHtml, wrapEmail } from "./layout";

/** Human-readable Spanish title per report type. */
const REPORT_TITLES: Record<ReportType, string> = {
  daily: "Reporte diario",
  weekly: "Reporte semanal",
  monthly: "Reporte mensual",
};

const AFFINITY_LINE_COLOR = "#8b5cf6";
const COMPLETION_BAR_COLOR = "#22c55e";
const CURRENT_BUCKET_BAR_COLOR = "#16a34a";
const PAST_BUCKET_BAR_COLOR = "#86efac";

export interface RenderedEmail {
  subject: string;
  html: string;
}

/** Formats a nullable affinity ratio as a percentage string or a dash when unavailable. */
function affinityLabel(affinity: number | null): string {
  return affinity === null ? "—" : `${ratioToPercent(affinity)}%`;
}

/** Maps completions to bar-chart data using each bucket's label. */
function toBucketData(buckets: ComparisonBucket[], completions: Completion[]): ChartDatum[] {
  return buckets.map((bucket, i) => ({ label: bucket.label, value: completions[i]?.rate ?? 0 }));
}

/** Per-bucket bar colors: highlight the current period vs. the comparison periods. */
function bucketBarColors(buckets: ComparisonBucket[]): string[] {
  return buckets.map((b) => (b.isCurrent ? CURRENT_BUCKET_BAR_COLOR : PAST_BUCKET_BAR_COLOR));
}

/** The global summary block: affinity headline + completion comparison chart. */
function renderGlobalSection(data: ReportData): string {
  const completionData = toBucketData(data.buckets, data.globalCompletions);
  // A line chart reads best for the 5-day daily trend; bars for the 2-period week/month compare.
  const chart =
    data.type === "daily"
      ? renderLineChart(completionData, { lineColor: COMPLETION_BAR_COLOR })
      : renderBarChart(completionData, { barColors: bucketBarColors(data.buckets) });

  return `
    <h2 style="font-size:18px;color:#111827;margin:24px 0 8px;">Resumen global</h2>
    <p style="margin:0 0 4px;font-size:15px;color:#374151;">
      Afinidad global: <strong style="color:${AFFINITY_LINE_COLOR};font-size:20px;">${affinityLabel(data.globalAffinity)}</strong>
    </p>
    <p style="margin:0 0 8px;font-size:13px;color:#6b7280;">Cumplimiento de tareas planificadas por periodo:</p>
    <div>${chart}</div>
  `;
}

/** One habit row: emoji + title + current status, affinity progress bar, and per-bucket bars. */
function renderHabitRow(
  habit: ReportData["habits"][number],
  buckets: ComparisonBucket[],
): string {
  const emoji = emojiForIcon(habit.iconId);
  const title = escapeHtml(habit.title);
  const statusBadge = habit.currentFulfilled
    ? `<span style="color:#16a34a;font-weight:600;">✓ cumplido</span>`
    : `<span style="color:#9ca3af;">pendiente</span>`;
  const affinityBar = renderProgressBar(habit.affinity ?? 0, { fillColor: AFFINITY_LINE_COLOR });
  const barChart = renderBarChart(toBucketData(buckets, habit.bucketCompletions), {
    barColors: bucketBarColors(buckets),
  });

  return `
    <div style="border-top:1px solid #e5e7eb;padding:16px 0;">
      <div style="font-size:16px;color:#111827;margin-bottom:6px;">
        <span style="font-size:20px;">${emoji}</span>
        <strong>${title}</strong> · ${statusBadge}
      </div>
      <div style="font-size:13px;color:#6b7280;margin-bottom:6px;">
        Afinidad: <strong>${affinityLabel(habit.affinity)}</strong>
      </div>
      <div style="margin-bottom:8px;">${affinityBar}</div>
      <div>${barChart}</div>
    </div>
  `;
}

/** The per-habit breakdown section. */
function renderHabitsSection(data: ReportData): string {
  if (data.habits.length === 0) {
    return `<h2 style="font-size:18px;color:#111827;margin:24px 0 8px;">Por hábito</h2>
      <p style="color:#6b7280;font-size:14px;">No hay hábitos activos.</p>`;
  }
  const rows = data.habits.map((h) => renderHabitRow(h, data.buckets)).join("");
  return `<h2 style="font-size:18px;color:#111827;margin:24px 0 8px;">Por hábito</h2>${rows}`;
}

/** The per-category breakdown section (aggregate completion per category). */
function renderCategoriesSection(data: ReportData): string {
  if (data.categories.length === 0) return "";
  const rows = data.categories
    .map((cat) => {
      const swatch = cat.color
        ? `<span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${escapeHtml(cat.color)};margin-right:6px;"></span>`
        : "";
      const chart = renderBarChart(toBucketData(data.buckets, cat.bucketCompletions), {
        barColors: bucketBarColors(data.buckets),
      });
      return `
        <div style="border-top:1px solid #e5e7eb;padding:16px 0;">
          <div style="font-size:15px;color:#111827;margin-bottom:8px;">${swatch}<strong>${escapeHtml(cat.name)}</strong></div>
          <div>${chart}</div>
        </div>`;
    })
    .join("");
  return `<h2 style="font-size:18px;color:#111827;margin:24px 0 8px;">Por categoría</h2>${rows}`;
}

/** Renders the full report email for the given data model. */
export function renderReportEmail(data: ReportData): RenderedEmail {
  const title = REPORT_TITLES[data.type];
  const generatedDate = escapeHtml(data.generatedAtISO.slice(0, 10));

  const body = `
    <h1 style="margin:0 0 4px;font-size:24px;color:#111827;">${title}</h1>
    <p style="margin:0 0 8px;color:#6b7280;font-size:13px;">Generado el ${generatedDate}</p>
    ${renderGlobalSection(data)}
    ${renderHabitsSection(data)}
    ${renderCategoriesSection(data)}
  `;

  return {
    subject: `📊 ${title} · ${generatedDate}`,
    html: wrapEmail(title, body),
  };
}
