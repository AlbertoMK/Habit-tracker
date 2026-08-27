import { describe, it, expect } from "vitest";
import {
  escapeXml,
  ratioToPercent,
  renderBarChart,
  renderLineChart,
  renderProgressBar,
} from "../charts";

describe("ratioToPercent", () => {
  it("scales a ratio to an integer percentage", () => {
    expect(ratioToPercent(0.5)).toBe(50);
    expect(ratioToPercent(1)).toBe(100);
    expect(ratioToPercent(0)).toBe(0);
  });

  it("clamps out-of-range and NaN values", () => {
    expect(ratioToPercent(1.5)).toBe(100);
    expect(ratioToPercent(-0.2)).toBe(0);
    expect(ratioToPercent(Number.NaN)).toBe(0);
  });
});

describe("escapeXml", () => {
  it("escapes the five XML-significant characters", () => {
    expect(escapeXml(`<a href="x" title='y' & z>`)).toBe(
      "&lt;a href=&quot;x&quot; title=&apos;y&apos; &amp; z&gt;",
    );
  });
});

describe("renderBarChart", () => {
  it("renders one <rect> bar per datum plus the axis baseline", () => {
    const svg = renderBarChart([
      { label: "A", value: 1 },
      { label: "B", value: 0.5 },
      { label: "C", value: 0 },
    ]);
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg.endsWith("</svg>")).toBe(true);
    // 3 bars → 3 <rect ...>
    expect(svg.match(/<rect /g)?.length).toBe(3);
    // Percentages are printed for each bar.
    expect(svg).toContain("100%");
    expect(svg).toContain("50%");
    // Labels are present.
    expect(svg).toContain(">A<");
  });

  it("gives a full-value bar more height than a half-value bar", () => {
    const svg = renderBarChart([
      { label: "full", value: 1 },
      { label: "half", value: 0.5 },
    ]);
    const heights = [...svg.matchAll(/<rect [^>]*height="([\d.]+)"/g)].map((m) => Number(m[1]));
    expect(heights).toHaveLength(2);
    expect(heights[0]).toBeGreaterThan(heights[1]);
  });

  it("escapes labels to prevent SVG/HTML injection", () => {
    const svg = renderBarChart([{ label: "<script>", value: 1 }]);
    expect(svg).toContain("&lt;script&gt;");
    expect(svg).not.toContain("<script>");
  });

  it("renders an empty (axes-only) chart with no data", () => {
    const svg = renderBarChart([]);
    expect(svg).toContain("<svg");
    expect(svg.match(/<rect /g)).toBeNull();
  });
});

describe("renderLineChart", () => {
  it("renders a polyline with one point per datum", () => {
    const svg = renderLineChart([
      { label: "d1", value: 0.2 },
      { label: "d2", value: 0.8 },
      { label: "d3", value: 0.5 },
    ]);
    expect(svg).toContain("<polyline");
    // 3 points → 3 dots.
    expect(svg.match(/<circle /g)?.length).toBe(3);
    const points = svg.match(/points="([^"]+)"/)?.[1] ?? "";
    expect(points.trim().split(/\s+/)).toHaveLength(3);
  });

  it("centers a single data point", () => {
    const svg = renderLineChart([{ label: "only", value: 1 }]);
    expect(svg.match(/<circle /g)?.length).toBe(1);
  });
});

describe("renderProgressBar", () => {
  it("fills proportionally to the ratio", () => {
    const svg = renderProgressBar(0.25, { width: 200 });
    // Track + fill = 2 rects; the fill width is 25% of 200 = 50.
    const widths = [...svg.matchAll(/<rect [^>]*width="([\d.]+)"/g)].map((m) => Number(m[1]));
    expect(widths[0]).toBe(200); // track
    expect(widths[1]).toBe(50); // fill
  });

  it("clamps a full/overflowing ratio to the track width", () => {
    const svg = renderProgressBar(2, { width: 120 });
    const widths = [...svg.matchAll(/<rect [^>]*width="([\d.]+)"/g)].map((m) => Number(m[1]));
    expect(widths[1]).toBe(120);
  });
});
