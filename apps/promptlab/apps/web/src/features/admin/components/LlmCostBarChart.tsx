'use client';

import * as React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { LlmCostByWorkspace } from '../api/client';

interface LlmCostBarChartProps {
  data: LlmCostByWorkspace[];
  height?: number;
}

const formatEur = (n: number): string =>
  new Intl.NumberFormat('en-IE', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(n);

/**
 * Horizontal-ish LLM cost bar chart, ranked by workspace.
 * Used on /admin/analytics to spot heavy users.
 */
export function LlmCostBarChart({ data, height = 320 }: LlmCostBarChartProps) {
  const sorted = [...data].sort((a, b) => b.costEur - a.costEur);
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={sorted}
          layout="vertical"
          margin={{ top: 8, right: 16, bottom: 8, left: 60 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
          <XAxis
            type="number"
            tick={{ fontSize: 10 }}
            tickFormatter={(v: number) => `€${v.toFixed(0)}`}
          />
          <YAxis
            type="category"
            dataKey="workspaceName"
            tick={{ fontSize: 10 }}
            width={120}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: 'hsl(var(--card))',
              border: '1px solid hsl(var(--border))',
              borderRadius: 6,
              fontSize: 12,
            }}
            formatter={(v: number) => formatEur(v)}
          />
          <Bar dataKey="costEur" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
