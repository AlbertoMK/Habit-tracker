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

export interface AffinityHistoryDatum {
  /** ISO date (YYYY-MM-DD) of the snapshot. */
  date: string;
  /** 0–100 affinity percentage captured that day. */
  affinity: number;
}

export interface AffinityHistoryChartProps {
  data: AffinityHistoryDatum[];
  /** Line colour (hex or CSS var). Defaults to the accent token. */
  color?: string;
}

/** Formats an ISO date (YYYY-MM-DD) to a compact "DD/MM" axis label without locale deps. */
function shortLabel(iso: string): string {
  const [, month, day] = iso.split("-");
  return month && day ? `${day}/${month}` : iso;
}

/**
 * Historical evolution of goal affinity over time (requirement 6). Plots persisted daily
 * snapshots (global or per-habit) as a line chart, Y-axis 0–100% to match how affinity is shown
 * elsewhere ({@link StatsCharts} / {@link CompletionLineChart}).
 *
 * Because snapshots are only captured going forward (past days can't be reconstructed), the
 * series starts sparse and grows over time. With fewer than 2 points a line is meaningless, so
 * an explanatory message is shown instead of a broken/empty chart.
 */
export function AffinityHistoryChart({ data, color = "var(--accent)" }: AffinityHistoryChartProps) {
  if (data.length < 2) {
    return (
      <Text variant="body" color="secondary">
        Aún no hay suficiente histórico para mostrar la evolución. Los datos se empiezan a
        registrar a diario desde ahora y el gráfico irá creciendo con el tiempo.
      </Text>
    );
  }

  const chartData = data.map((d) => ({ label: shortLabel(d.date), affinity: d.affinity }));

  return (
    <div style={{ width: "100%", height: 220 }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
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
            formatter={(value) => [`${Number(value)}%`, "Afinidad"]}
            contentStyle={{
              background: "var(--surface-elevated)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-md)", boxShadow: "var(--shadow-lg)",
              color: "var(--text-primary)",
            }}
          />
          <Line
            type="monotone"
            dataKey="affinity"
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
