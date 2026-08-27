/**
 * Unit test for the presentational {@link HeatmapCell} (requirement 7.1).
 *
 * The vitest environment is "node", so instead of a DOM we render the component to static
 * markup with react-dom/server (works headless) and assert it renders without crashing for
 * every state/prop combination, plus check the pure {@link heatmapCellStyle} rules directly.
 * `React.createElement` is used (not JSX) so the test stays a plain `.ts` file.
 */
import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { HeatmapCell, heatmapCellStyle, type HeatmapCellProps } from "../HeatmapCell";

const COLOR = "#B5EAD7";

function render(props: HeatmapCellProps): string {
  return renderToStaticMarkup(createElement(HeatmapCell, props));
}

describe("HeatmapCell", () => {
  it("renders without crashing for every state / periodClosed / size / intensity combination", () => {
    const states = ["no-data", "met", "failed"] as const;
    const sizes = ["sm", "md"] as const;
    for (const state of states) {
      for (const size of sizes) {
        for (const periodClosed of [true, false]) {
          for (const intensity of [0, 0.5, 1]) {
            const html = render({ state, color: COLOR, periodClosed, size, intensity });
            expect(html).toContain("<span");
            expect(html).toContain(`data-state="${state}"`);
          }
        }
      }
    }
  });

  it("composes a readable native tooltip from the date label and state", () => {
    expect(render({ state: "met", color: COLOR, periodClosed: true, dateLabel: "15 ago" })).toContain(
      'title="15 ago — cumplido"',
    );
    expect(render({ state: "no-data", color: COLOR, periodClosed: false, dateLabel: "15 ago" })).toContain(
      'title="15 ago — sin datos"',
    );
    // A partial, still-open "met" cell reads as in-progress.
    expect(
      render({ state: "met", color: COLOR, periodClosed: false, intensity: 0.5, dateLabel: "15 ago" }),
    ).toContain('title="15 ago — en progreso"');
  });

  it("honours an explicit title override", () => {
    expect(render({ state: "failed", color: COLOR, periodClosed: true, title: "Custom" })).toContain(
      'title="Custom"',
    );
  });
});

describe("heatmapCellStyle", () => {
  it("no-data uses the neutral surface token and no state border", () => {
    const style = heatmapCellStyle({ state: "no-data", color: COLOR, periodClosed: true });
    expect(style.backgroundColor).toBe("var(--color-surface-sunken)");
    expect(style.border).toContain("transparent");
  });

  it("met fills fully and shows a green border only when the period is closed", () => {
    const closed = heatmapCellStyle({ state: "met", color: COLOR, periodClosed: true });
    expect(closed.backgroundColor).toContain(`${COLOR} 100%`);
    expect(closed.border).toContain("var(--color-success)");

    const open = heatmapCellStyle({ state: "met", color: COLOR, periodClosed: false });
    expect(open.border).toContain("transparent");
  });

  it("met applies intensity as a partial fill while the period is open", () => {
    const partial = heatmapCellStyle({ state: "met", color: COLOR, periodClosed: false, intensity: 0.5 });
    expect(partial.backgroundColor).toContain(`${COLOR} 50%`);
    // Once closed, intensity is ignored and the fill is full.
    const closed = heatmapCellStyle({ state: "met", color: COLOR, periodClosed: true, intensity: 0.5 });
    expect(closed.backgroundColor).toContain(`${COLOR} 100%`);
  });

  it("failed uses a diagonal-stripe pattern and a red border when the period is closed", () => {
    const style = heatmapCellStyle({ state: "failed", color: COLOR, periodClosed: true });
    expect(style.backgroundImage).toContain("repeating-linear-gradient(45deg");
    expect(style.border).toContain("var(--color-danger)");
  });
});
