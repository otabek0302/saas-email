'use client';

import * as React from 'react';
import { Loader2, Mail, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/shared/lib/utils';
import { useConnectorHealth } from '../hooks/use-mrr';

const PROVIDER_LABEL = {
  gmail: 'Gmail',
  microsoft365: 'Microsoft 365',
  imap: 'Generic IMAP',
};

/**
 * Per-provider connector health card grid.
 *
 * Shows success rate, error count, avg latency, and # of accounts in
 * error state for each of: Gmail, MS365, IMAP. When success rate dips
 * below 95% the card flips to a destructive border/badge so on-call
 * spots it without reading numbers.
 */
export function ConnectorHealthGrid() {
  const { data, isLoading } = useConnectorHealth();

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, idx) => (
          <Card key={idx} className="p-12 text-center">
            <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />
          </Card>
        ))}
      </div>
    );
  }

  const rows = data ?? [];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      {rows.map((row) => {
        const isHealthy = row.successRatePct >= 95;
        return (
          <Card
            key={row.provider}
            className={cn(
              'overflow-hidden',
              !isHealthy && 'border-destructive/40 bg-destructive/5',
            )}
          >
            <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <Mail className="h-4 w-4 text-muted-foreground" />
                {PROVIDER_LABEL[row.provider]}
              </CardTitle>
              {isHealthy ? (
                <Badge variant="success" className="text-[10px]">
                  <CheckCircle2 className="h-3 w-3" />
                  healthy
                </Badge>
              ) : (
                <Badge variant="destructive" className="text-[10px]">
                  <AlertTriangle className="h-3 w-3" />
                  degraded
                </Badge>
              )}
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-baseline justify-between">
                <span className="font-mono text-3xl font-bold tabular-nums">
                  {row.successRatePct.toFixed(1)}%
                </span>
                <span className="text-xs text-muted-foreground">success rate</span>
              </div>
              <dl className="grid grid-cols-3 gap-2 text-xs">
                <div>
                  <dt className="text-muted-foreground">Accounts</dt>
                  <dd className="font-mono">{row.totalAccounts}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">In error</dt>
                  <dd
                    className={cn(
                      'font-mono',
                      row.accountsInError > 0 && 'text-destructive',
                    )}
                  >
                    {row.accountsInError}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Avg latency</dt>
                  <dd className="font-mono">{row.avgLatencyMs}ms</dd>
                </div>
              </dl>
              <p className="text-[10px] text-muted-foreground">
                {row.errorCount24h} errors in the last 24 h
              </p>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
