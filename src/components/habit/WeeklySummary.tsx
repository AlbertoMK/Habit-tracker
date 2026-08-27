"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Text } from "@/components/ui/Text";

export interface WeeklySummaryDatum {
  label: string;
  /** 0–100 proportion of that day's planned tasks completed. */
  ratio: number;
  total: number;
  completed: number;
}

export interface WeeklySummaryProps {
  data: WeeklySummaryDatum[];
}

/** Band colour so "how did today go?" reads by colour first (requirement 8bis.5). */
function colorFor(ratio: number, hasTasks: boolean): string {
  if (!hasTasks) return "var(--surface-sunken)";
  if (ratio >= 70) return "var(--success)";
  if (ratio >= 40) return "var(--warning)";
  return "var(--danger)";
}

/**
 * Weekly summary (requirement 7, planning point 7): one bar per day for the last 7 days, showing
 * the aggregate proportion of that day's planned tasks completed across ALL habits. Bars are
 * colour-banded (success/warning/danger) so the week reads at a glance; days with no planned
 * tasks render as a neutral track. Responsive via recharts' ResponsiveContainer.
 */
export function WeeklySummary({ data }: WeeklySummaryProps) {
  const hasAnyTasks = data.some((d) => d.total > 0);
  if (!hasAnyTasks) {
    return (
      <Text variant="body" color="secondary">
        No hubo tareas planificadas en los últimos 7 días.
      </Text>
    );
  }

  return (
    <div style={{ width: "100%", height: 200 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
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
            cursor={{ fill: "var(--surface-sunken)" }}
            formatter={(value, _name, item) => {
              const datum = item?.payload as WeeklySummaryDatum | undefined;
              const detail = datum ? ` (${datum.completed}/${datum.total})` : "";
              return [`${Number(value)}%${detail}`, "Completado"];
            }}
            contentStyle={{
              background: "var(--surface-elevated)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-md)", boxShadow: "var(--shadow-lg)",
              color: "var(--text-primary)",
            }}
          />
          <Bar dataKey="ratio" radius={[6, 6, 0, 0]} isAnimationActive>
            {data.map((d) => (
              <Cell key={d.label} fill={colorFor(d.ratio, d.total > 0)} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
