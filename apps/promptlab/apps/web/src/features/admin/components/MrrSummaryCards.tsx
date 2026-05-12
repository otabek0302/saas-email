'use client';

import * as React from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Activity,
  CircleDollarSign,
  TrendingDown,
  UserPlus,
  AlertCircle,
  AlertTriangle,
  Info,
} from 'lucide-react';
import { Area, AreaChart, ResponsiveContainer } from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/shared/lib/utils';
import { useMrrSummary } from '../hooks/use-mrr';

const formatEur = (n: number): string =>
  new Intl.NumberFormat('en-IE', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(n);

const formatPct = (n: number): string =>
  `${n >= 0 ? '+' : ''}${n.toFixed(1)}%`;

interface SummaryCardProps {
  title: string;
  value: string;
  changePct: number;
  /** When true, "down" trend is GOOD (e.g. LLM cost) — flips colour cues. */
  invertTrend?: boolean;
  series: number[];
  icon: React.ElementType;
  isLoading?: boolean;
}

function SummaryCard({
  title,
  value,
  changePct,
  invertTrend,
  series,
  icon: Icon,
  isLoading,
}: SummaryCardProps) {
  const trendIsUp = changePct >= 0;
  const trendIsHealthy = invertTrend ? !trendIsUp : trendIsUp;
  const TrendIcon = trendIsUp ? ArrowUpRight : ArrowDownRight;
  const data = series.map((y, x) => ({ x, y }));
  const sparkColor = trendIsHealthy ? 'hsl(var(--success))' : 'hsl(var(--destructive))';

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
        <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          {title}
        </CardTitle>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-baseline justify-between">
          <span className="text-2xl font-bold tracking-tight">
            {isLoading ? '—' : value}
          </span>
          <span
            className={cn(
              'inline-flex items-center gap-0.5 text-xs font-medium',
              trendIsHealthy ? 'text-success' : 'text-destructive',
            )}
          >
            <TrendIcon className="h-3 w-3" />
            {formatPct(changePct)}
          </span>
        </div>
        <div className="h-12 -mx-2">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 2, bottom: 2, left: 2, right: 2 }}>
              <defs>
                <linearGradient id={`spark-${title}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={sparkColor} stopOpacity={0.4} />
                  <stop offset="100%" stopColor={sparkColor} stopOpacity={0} />
                </linearGradient>
              </defs>
              <Area
                type="monotone"
                dataKey="y"
                stroke={sparkColor}
                strokeWidth={1.5}
                fill={`url(#spark-${title})`}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * 4 SummaryCards + alerts panel — top of the admin dashboard.
 *
 * Cards: MRR, signups today, sync health rate, LLM cost MTD.
 * Each card has a Recharts area-sparkline showing 30-day trend.
 */
export function MrrSummaryCards() {
  const { data, isLoading } = useMrrSummary();
  const summary = data ?? null;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryCard
          title="MRR"
          value={summary ? formatEur(summary.mrrEur) : '—'}
          changePct={summary?.mrrChangePct ?? 0}
          series={summary?.sparklines.mrr ?? []}
          icon={CircleDollarSign}
          isLoading={isLoading}
        />
        <SummaryCard
          title="Signups today"
          value={summary ? summary.signupsToday.toString() : '—'}
          changePct={summary?.signupsTodayChangePct ?? 0}
          series={summary?.sparklines.signups ?? []}
          icon={UserPlus}
          isLoading={isLoading}
        />
        <SummaryCard
          title="Sync health"
          value={summary ? `${summary.syncHealthRatePct.toFixed(1)}%` : '—'}
          changePct={summary?.syncHealthChangePct ?? 0}
          series={summary?.sparklines.syncHealth ?? []}
          icon={Activity}
          isLoading={isLoading}
        />
        <SummaryCard
          title="LLM cost MTD"
          value={summary ? formatEur(summary.llmCostMtdEur) : '—'}
          changePct={summary?.llmCostMtdChangePct ?? 0}
          invertTrend
          series={summary?.sparklines.llmCost ?? []}
          icon={TrendingDown}
          isLoading={isLoading}
        />
      </div>

      {summary && summary.alerts.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              Live alerts
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {summary.alerts.map((alert) => {
              const Icon = SEVERITY_ICON[alert.severity];
              return (
                <div
                  key={alert.id}
                  className="flex items-start gap-3 rounded-md border bg-background p-3"
                >
                  <Icon
                    className={cn(
                      'mt-0.5 h-4 w-4 shrink-0',
                      alert.severity === 'info' && 'text-muted-foreground',
                      alert.severity === 'warning' && 'text-warning',
                      alert.severity === 'critical' && 'text-destructive',
                    )}
                  />
                  <div className="flex-1 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium">{alert.message}</span>
                      <Badge
                        variant={SEVERITY_BADGE[alert.severity]}
                        className="text-[10px]"
                      >
                        {alert.severity}
                      </Badge>
                    </div>
                    {alert.detail && (
                      <p className="text-xs text-muted-foreground">{alert.detail}</p>
                    )}
                    <p className="font-mono text-[10px] text-muted-foreground">
                      {new Date(alert.ts).toLocaleString()}
                    </p>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

const SEVERITY_ICON = {
  info: Info,
  warning: AlertTriangle,
  critical: AlertCircle,
} as const;

const SEVERITY_BADGE: Record<string, 'secondary' | 'warning' | 'destructive'> = {
  info: 'secondary',
  warning: 'warning',
  critical: 'destructive',
};

