'use client';

import * as React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { TrialFunnelPoint } from '../api/client';

interface TrialFunnelChartProps {
  data: TrialFunnelPoint[];
  height?: number;
}

const STAGE_LABEL: Record<TrialFunnelPoint['stage'], string> = {
  signup: 'Signup',
  connected: 'Mailbox connected',
  first_extract: 'First extract',
  paid: 'Paid',
};

/**
 * Trial-conversion funnel.
 *
 * Acceptance (TASK-113): "Funnel for trial conversion 3d vs 7d". We use a
 * grouped bar chart in funnel form (each stage shows 3-day cohort vs 7-day
 * cohort). Recharts doesn't ship a native funnel component, but the
 * decreasing bar widths visually communicate the funnel concept.
 */
export function TrialFunnelChart({ data, height = 320 }: TrialFunnelChartProps) {
  const display = data.map((row) => ({
    ...row,
    stageLabel: STAGE_LABEL[row.stage],
  }));

  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={display} margin={{ top: 8, right: 16, bottom: 8, left: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
          <XAxis dataKey="stageLabel" tick={{ fontSize: 11 }} />
          <YAxis tick={{ fontSize: 10 }} />
          <Tooltip
            contentStyle={{
              backgroundColor: 'hsl(var(--card))',
              border: '1px solid hsl(var(--border))',
              borderRadius: 6,
              fontSize: 12,
            }}
          />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          <Bar dataKey="count3d" name="3-day cohort" fill="hsl(var(--accent))" radius={[4, 4, 0, 0]}>
            {display.map((_, idx) => (
              <Cell key={idx} fill="hsl(var(--accent))" />
            ))}
          </Bar>
          <Bar dataKey="count7d" name="7-day cohort" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]}>
            {display.map((_, idx) => (
              <Cell key={idx} fill="hsl(var(--primary))" />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
