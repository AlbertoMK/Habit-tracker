/**
 * Hand-rolled inline SVG chart generators for HTML emails (requirement 4.3).
 *
 * Email clients cannot run JavaScript, so browser charting libraries (recharts, etc.) are
 * unusable here. Instead these pure functions emit static, self-contained `<svg>` markup that
 * renders in any mail client that supports inline SVG. The math is intentionally simple
 * (linear scaling of 0..1 ratios to pixel coordinates) so it is fully unit-testable without a
 * DOM or canvas — no native dependencies, keeping the image light for a Raspberry Pi.
 *
 * All series values are expected as ratios in the [0,1] range (e.g. completion/affinity), which
 * the charts render as percentages.
 */

// ---- Shared layout constants (no magic numbers) ----
const CHART_WIDTH = 520;
const CHART_HEIGHT = 200;
const PADDING_LEFT = 40;
const PADDING_RIGHT = 16;
const PADDING_TOP = 16;
const PADDING_BOTTOM = 40;
const BAR_GAP = 10;
const AXIS_COLOR = "#d1d5db";
const LABEL_COLOR = "#6b7280";
const LABEL_FONT_SIZE = 11;
const VALUE_FONT_SIZE = 11;
const DEFAULT_BAR_COLOR = "#22c55e";
const DEFAULT_LINE_COLOR = "#3b82f6";
const LINE_POINT_RADIUS = 3;
const RATIO_MIN = 0;
const RATIO_MAX = 1;
const PERCENT_SCALE = 100;
const COORD_PRECISION = 2;

const PLOT_WIDTH = CHART_WIDTH - PADDING_LEFT - PADDING_RIGHT;
const PLOT_HEIGHT = CHART_HEIGHT - PADDING_TOP - PADDING_BOTTOM;
const PLOT_BOTTOM = PADDING_TOP + PLOT_HEIGHT;

export interface ChartDatum {
  /** Axis label shown under the bar / point. */
  label: string;
  /** Value as a ratio in [0,1]. Values outside the range are clamped. */
  value: number;
}

export interface BarChartOptions {
  barColor?: string;
  /** Optional per-bar colors (aligned to data order); overrides `barColor` when present. */
  barColors?: string[];
}

export interface LineChartOptions {
  lineColor?: string;
}

/** Clamp a raw value into the [0,1] ratio range, treating NaN as 0. */
function clampRatio(value: number): number {
  if (Number.isNaN(value)) return RATIO_MIN;
  return Math.max(RATIO_MIN, Math.min(RATIO_MAX, value));
}

/** Round a coordinate for deterministic, compact output. */
function round(value: number): number {
  const factor = 10 ** COORD_PRECISION;
  return Math.round(value * factor) / factor;
}

/** Ratio [0,1] → integer percentage for display. */
export function ratioToPercent(ratio: number): number {
  return Math.round(clampRatio(ratio) * PERCENT_SCALE);
}

/** Escapes the five XML-significant characters so labels are safe inside SVG/HTML. */
export function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** Y pixel coordinate for a given ratio (0 at the axis baseline, 1 at the top). */
function yForRatio(ratio: number): number {
  return round(PLOT_BOTTOM - clampRatio(ratio) * PLOT_HEIGHT);
}

/** The horizontal gridlines + Y axis labels (0%, 50%, 100%) shared by both chart types. */
function renderAxes(): string {
  const gridRatios = [0, 0.5, 1];
  const lines = gridRatios
    .map((ratio) => {
      const y = yForRatio(ratio);
      const gridline = `<line x1="${PADDING_LEFT}" y1="${y}" x2="${PADDING_LEFT + PLOT_WIDTH}" y2="${y}" stroke="${AXIS_COLOR}" stroke-width="1" />`;
      const text = `<text x="${PADDING_LEFT - 6}" y="${y + 3}" text-anchor="end" font-size="${LABEL_FONT_SIZE}" fill="${LABEL_COLOR}">${ratioToPercent(ratio)}%</text>`;
      return gridline + text;
    })
    .join("");
  return lines;
}

function openSvg(titleFallback: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CHART_WIDTH}" height="${CHART_HEIGHT}" viewBox="0 0 ${CHART_WIDTH} ${CHART_HEIGHT}" role="img" aria-label="${escapeXml(titleFallback)}">`;
}

/**
 * Renders a vertical bar chart. Each datum's value (ratio 0..1) becomes a bar whose height is
 * proportional to the value; the percentage is printed above the bar and the label below it.
 */
export function renderBarChart(data: ChartDatum[], options: BarChartOptions = {}): string {
  const title = "Gráfico de barras";
  if (data.length === 0) {
    return `${openSvg(title)}${renderAxes()}</svg>`;
  }
  const barColor = options.barColor ?? DEFAULT_BAR_COLOR;
  const slotWidth = PLOT_WIDTH / data.length;
  const barWidth = Math.max(1, slotWidth - BAR_GAP);

  const bars = data
    .map((datum, index) => {
      const ratio = clampRatio(datum.value);
      const x = round(PADDING_LEFT + index * slotWidth + (slotWidth - barWidth) / 2);
      const y = yForRatio(ratio);
      const height = round(PLOT_BOTTOM - y);
      const fill = options.barColors?.[index] ?? barColor;
      const centerX = round(x + barWidth / 2);
      const rect = `<rect x="${x}" y="${y}" width="${round(barWidth)}" height="${height}" fill="${fill}" rx="3" />`;
      const value = `<text x="${centerX}" y="${round(y - 4)}" text-anchor="middle" font-size="${VALUE_FONT_SIZE}" fill="${LABEL_COLOR}">${ratioToPercent(ratio)}%</text>`;
      const label = `<text x="${centerX}" y="${PLOT_BOTTOM + 16}" text-anchor="middle" font-size="${LABEL_FONT_SIZE}" fill="${LABEL_COLOR}">${escapeXml(datum.label)}</text>`;
      return rect + value + label;
    })
    .join("");

  return `${openSvg(title)}${renderAxes()}${bars}</svg>`;
}

/**
 * Renders a line chart connecting the data points (ratios 0..1). Useful for evolution series
 * such as daily completion or affinity over time. Draws a polyline plus a dot at each point.
 */
export function renderLineChart(data: ChartDatum[], options: LineChartOptions = {}): string {
  const title = "Gráfico de líneas";
  if (data.length === 0) {
    return `${openSvg(title)}${renderAxes()}</svg>`;
  }
  const lineColor = options.lineColor ?? DEFAULT_LINE_COLOR;
  // With a single point, center it; otherwise spread points across the full plot width.
  const step = data.length > 1 ? PLOT_WIDTH / (data.length - 1) : 0;

  const coords = data.map((datum, index) => {
    const x = round(data.length > 1 ? PADDING_LEFT + index * step : PADDING_LEFT + PLOT_WIDTH / 2);
    const y = yForRatio(datum.value);
    return { x, y, datum };
  });

  const polyline = `<polyline fill="none" stroke="${lineColor}" stroke-width="2" points="${coords
    .map((c) => `${c.x},${c.y}`)
    .join(" ")}" />`;

  const dots = coords
    .map((c) => {
      const dot = `<circle cx="${c.x}" cy="${c.y}" r="${LINE_POINT_RADIUS}" fill="${lineColor}" />`;
      const value = `<text x="${c.x}" y="${round(c.y - 6)}" text-anchor="middle" font-size="${VALUE_FONT_SIZE}" fill="${LABEL_COLOR}">${ratioToPercent(c.datum.value)}%</text>`;
      const label = `<text x="${c.x}" y="${PLOT_BOTTOM + 16}" text-anchor="middle" font-size="${LABEL_FONT_SIZE}" fill="${LABEL_COLOR}">${escapeXml(c.datum.label)}</text>`;
      return dot + value + label;
    })
    .join("");

  return `${openSvg(title)}${renderAxes()}${polyline}${dots}</svg>`;
}

// ---- Inline progress bar (compact, for per-habit rows) ----
const PROGRESS_BAR_WIDTH = 160;
const PROGRESS_BAR_HEIGHT = 14;
const PROGRESS_TRACK_COLOR = "#e5e7eb";
const PROGRESS_FILL_COLOR = "#22c55e";
const PROGRESS_BAR_RADIUS = 7;

export interface ProgressBarOptions {
  fillColor?: string;
  width?: number;
}

/**
 * Renders a compact horizontal progress bar for a single ratio (0..1). Used inline next to a
 * habit's title in the report to show its completion/affinity at a glance.
 */
export function renderProgressBar(ratio: number, options: ProgressBarOptions = {}): string {
  const width = options.width ?? PROGRESS_BAR_WIDTH;
  const fillColor = options.fillColor ?? PROGRESS_FILL_COLOR;
  const clamped = clampRatio(ratio);
  const fillWidth = round(width * clamped);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${PROGRESS_BAR_HEIGHT}" viewBox="0 0 ${width} ${PROGRESS_BAR_HEIGHT}" role="img" aria-label="${ratioToPercent(clamped)}%">` +
    `<rect x="0" y="0" width="${width}" height="${PROGRESS_BAR_HEIGHT}" rx="${PROGRESS_BAR_RADIUS}" fill="${PROGRESS_TRACK_COLOR}" />` +
    `<rect x="0" y="0" width="${fillWidth}" height="${PROGRESS_BAR_HEIGHT}" rx="${PROGRESS_BAR_RADIUS}" fill="${fillColor}" />` +
    `</svg>`
  );
}
