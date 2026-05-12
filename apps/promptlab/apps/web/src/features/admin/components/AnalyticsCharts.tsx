'use client';

import * as React from 'react';
import { Loader2 } from 'lucide-react';
import {
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { MrrLineChart } from './MrrLineChart';
import { TrialFunnelChart } from './TrialFunnelChart';
import { LlmCostBarChart } from './LlmCostBarChart';
import { useAdminAnalytics } from '../hooks/use-mrr';

const PLAN_COLORS = ['#94a3b8', '#6d28d9', '#0ea5e9', '#f59e0b']; // muted, primary, sky, amber

/**
 * Composite analytics view (super-admin only).
 *
 * - MRR over 90 days (line)
 * - Plan mix (donut)
 * - Trial conversion funnel (3d vs 7d)
 * - LLM cost by workspace (horizontal bar)
 */
export function AnalyticsCharts() {
  const { data, isLoading } = useAdminAnalytics();

  if (isLoading || !data) {
    return (
      <Card className="p-16 text-center">
        <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />
      </Card>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>MRR · last 90 days</CardTitle>
        </CardHeader>
        <CardContent>
          <MrrLineChart data={data.mrrSeries} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Plan mix</CardTitle>
        </CardHeader>
        <CardContent>
          <div style={{ height: 320 }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.planMix}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={100}
                  paddingAngle={2}
                  dataKey="count"
                  nameKey="plan"
                  label={(entry: { plan: string; count: number }) =>
                    `${entry.plan} (${entry.count})`
                  }
                  labelLine={false}
                >
                  {data.planMix.map((_, idx) => (
                    <Cell key={idx} fill={PLAN_COLORS[idx % PLAN_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'hsl(var(--card))',
                    border: '1px solid hsl(var(--border))',
                    borderRadius: 6,
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Trial conversion · 3d vs 7d</CardTitle>
        </CardHeader>
        <CardContent>
          <TrialFunnelChart data={data.trialFunnel} />
        </CardContent>
      </Card>

      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle>LLM cost by workspace (MTD)</CardTitle>
        </CardHeader>
        <CardContent>
          <LlmCostBarChart data={data.llmCostByWorkspace} />
        </CardContent>
      </Card>
    </div>
  );
}
