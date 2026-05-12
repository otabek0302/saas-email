'use client';

import * as React from 'react';
import { Loader2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { useAdminWorkspaceDetail } from '../hooks/use-admin-users';

const formatEur = (n: number): string =>
  new Intl.NumberFormat('en-IE', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(n);

export function WorkspaceDetailCard({ workspaceId }: { workspaceId: string }) {
  const { data: ws, isLoading } = useAdminWorkspaceDetail(workspaceId);

  if (isLoading) {
    return (
      <Card className="p-12 text-center">
        <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />
      </Card>
    );
  }

  if (!ws) {
    return (
      <Card className="p-12 text-center text-sm text-muted-foreground">
        Workspace not found.
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between space-y-0">
        <div className="space-y-1">
          <CardTitle className="text-lg">{ws.name}</CardTitle>
          <p className="text-sm text-muted-foreground">{ws.ownerEmail}</p>
          <p className="font-mono text-[10px] text-muted-foreground">{ws.id}</p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <Badge>{ws.status}</Badge>
          <Badge variant="outline">{ws.plan}</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
          <Stat label="Seats" value={`${ws.seatCount} / ${ws.seatLimit}`} />
          <Stat label="MRR" value={formatEur(ws.mrrEur)} />
          <Stat label="Records" value={ws.recordCount.toLocaleString()} />
          <Stat label="LLM cost MTD" value={formatEur(ws.llmCostMtdEur)} />
          <Stat
            label="Sync success rate"
            value={`${ws.syncHealth.successRate.toFixed(1)}%`}
          />
          <Stat
            label="Last sync"
            value={
              ws.syncHealth.lastSyncAt
                ? new Date(ws.syncHealth.lastSyncAt).toLocaleString()
                : '—'
            }
          />
        </dl>

        <Separator />

        <p className="text-xs text-muted-foreground">
          For workspace-level destructive actions (suspend, force-deletion,
          plan override), use the audit-logged controls in the Billing and
          Feature Flag panels — admin write actions show as audit entries
          inline immediately.
        </p>
      </CardContent>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="font-mono text-sm">{value}</dd>
    </div>
  );
}
