"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Text } from "@/components/ui/Text";

export interface CompletionPointDatum {
  label: string;
  /** 0–100 completion ratio for the period. */
  ratio: number;
}

export interface CompletionLineChartProps {
  data: CompletionPointDatum[];
  /** The habit's accent colour (hex), used for the line. */
  color: string;
}

/**
 * Completion-over-time line chart for one habit (requirement 7). The X-axis is the last N closed
 * natural periods (per the habit's recurrence) and the Y-axis is the completion ratio 0–100%,
 * consistent with how affinity is shown in {@link StatsCharts}. The line is tinted with the
 * habit's own colour (requirement 1.1). Fully responsive via recharts' ResponsiveContainer.
 */
export function CompletionLineChart({ data, color }: CompletionLineChartProps) {
  if (data.length === 0) {
    return (
      <Text variant="body" color="secondary">
        Aún no hay periodos cerrados para mostrar la evolución.
      </Text>
    );
  }

  return (
    <div style={{ width: "100%", height: 220 }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: "var(--text-secondary)", fontSize: 12 }}
            tickLine={false}
            axisLine={{ stroke: "var(--border)" }}
          />
          <YAxis
            domain={[0, 100]}
            tick={{ fill: "var(--text-secondary)", fontSize: 12 }}
            tickLine={false}
            axisLine={false}
            unit="%"
            width={40}
          />
          <Tooltip
            cursor={{ stroke: "var(--border)" }}
            formatter={(value) => [`${Number(value)}%`, "Completitud"]}
            contentStyle={{
              background: "var(--surface-elevated)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-md)", boxShadow: "var(--shadow-lg)",
              color: "var(--text-primary)",
            }}
          />
          <Line
            type="monotone"
            dataKey="ratio"
            stroke={color}
            strokeWidth={3}
            dot={{ r: 4, fill: color, strokeWidth: 0 }}
            activeDot={{ r: 6 }}
            isAnimationActive
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
