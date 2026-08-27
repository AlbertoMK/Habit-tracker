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
import { Card } from "@/components/ui/Card";
import { Text } from "@/components/ui/Text";

export interface AffinityDatum {
  name: string;
  /** 0–100 affinity percentage. */
  affinity: number;
}

export interface StatsChartsProps {
  data: AffinityDatum[];
}

/**
 * Per-habit affinity bar chart (requirement 8bis.5 — colour-first, "at a glance"). Bars are
 * tinted by band: success ≥ 70, warning ≥ 40, danger below, so weak habits stand out. Colours
 * read from the design tokens (CSS vars) so they follow the user's palette and theme.
 *
 * The heatmap and completion line chart are a LATER phase; this renders what is computable now.
 */
export function StatsCharts({ data }: StatsChartsProps) {
  if (data.length === 0) {
    return (
      <Card padding="lg" className="text-center">
        <Text variant="title" color="secondary">
          Aún no hay datos de afinidad
        </Text>
        <Text variant="caption" color="secondary" className="mt-sm">
          Completa algunas tareas para empezar a ver tu consistencia.
        </Text>
      </Card>
    );
  }

  const colorFor = (v: number) =>
    v >= 70 ? "var(--success)" : v >= 40 ? "var(--warning)" : "var(--danger)";

  return (
    <Card padding="lg" className="flex flex-col gap-md">
      <Text variant="title">Afinidad por hábito</Text>
      <div style={{ width: "100%", height: Math.max(180, data.length * 44) }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ left: 8, right: 24 }}>
            <CartesianGrid horizontal={false} stroke="var(--border)" />
            <XAxis
              type="number"
              domain={[0, 100]}
              tick={{ fill: "var(--text-secondary)", fontSize: 12 }}
              unit="%"
            />
            <YAxis
              type="category"
              dataKey="name"
              width={120}
              tick={{ fill: "var(--text-secondary)", fontSize: 12 }}
            />
            <Tooltip
              cursor={{ fill: "var(--surface-sunken)" }}
              formatter={(value) => [`${Number(value)}%`, "Afinidad"]}
              contentStyle={{
                background: "var(--surface-elevated)",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius-md)", boxShadow: "var(--shadow-lg)",
                color: "var(--text-primary)",
              }}
            />
            <Bar dataKey="affinity" radius={[0, 6, 6, 0]} isAnimationActive>
              {data.map((d) => (
                <Cell key={d.name} fill={colorFor(d.affinity)} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}
