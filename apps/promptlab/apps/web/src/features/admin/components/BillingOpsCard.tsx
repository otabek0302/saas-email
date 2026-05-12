'use client';

import * as React from 'react';
import { Loader2 } from 'lucide-react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  useAdminBilling,
  useApproveRefund,
} from '../hooks/use-admin-users';
import { RefundDialog } from './RefundDialog';

const ALL = '__all__';

const STATUS_VARIANT = {
  paid: 'success',
  refunded: 'secondary',
  failed: 'destructive',
  past_due: 'warning',
} as const;

const formatEur = (n: number): string =>
  new Intl.NumberFormat('en-IE', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 2,
  }).format(n);

interface BillingOpsCardProps {
  /** Acting admin's role. Controls the refund-approval flow. */
  role: 'ADMIN' | 'SUPER_ADMIN' | 'OWNER';
}

export function BillingOpsCard({ role }: BillingOpsCardProps) {
  const [params, setParams] = React.useState<{ status?: string; page?: number }>({
    page: 0,
  });
  const { data, isLoading } = useAdminBilling(params);
  const rows = data?.rows ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / 25));
  const page = params.page ?? 0;

  const [refundTarget, setRefundTarget] = React.useState<{
    invoiceId: string;
    amountEur: number;
    workspaceName: string;
  } | null>(null);

  const approveMut = useApproveRefund();

  return (
    <div className="space-y-3">
      <div className="flex items-end gap-3">
        <div className="space-y-1.5">
          <Label className="text-xs">Status</Label>
          <Select
            value={params.status ?? ALL}
            onValueChange={(v) =>
              setParams({ ...params, status: v === ALL ? undefined : v, page: 0 })
            }
          >
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All</SelectItem>
              <SelectItem value="paid">Paid</SelectItem>
              <SelectItem value="refunded">Refunded</SelectItem>
              <SelectItem value="failed">Failed</SelectItem>
              <SelectItem value="past_due">Past due</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Invoice</TableHead>
              <TableHead>Workspace</TableHead>
              <TableHead>Plan</TableHead>
              <TableHead>Amount</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Paid at</TableHead>
              <TableHead className="w-44 text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={7} className="py-12 text-center text-sm text-muted-foreground">
                  <Loader2 className="mx-auto h-4 w-4 animate-spin" />
                </TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="py-12 text-center text-sm text-muted-foreground">
                  No invoices match.
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-mono text-xs">{row.id}</TableCell>
                  <TableCell>
                    <p className="text-sm font-medium">{row.workspaceName}</p>
                    <p className="font-mono text-[10px] text-muted-foreground">
                      {row.workspaceId}
                    </p>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="text-[10px] uppercase">
                      {row.plan}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {formatEur(row.amountEur)}
                  </TableCell>
                  <TableCell>
                    <Badge variant={STATUS_VARIANT[row.status]} className="text-[10px]">
                      {row.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {row.paidAt ? new Date(row.paidAt).toLocaleDateString() : '—'}
                  </TableCell>
                  <TableCell className="space-x-1 text-right">
                    {row.status === 'paid' && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setRefundTarget({
                            invoiceId: row.id,
                            amountEur: row.amountEur,
                            workspaceName: row.workspaceName,
                          })
                        }
                      >
                        Refund
                      </Button>
                    )}
                    {row.status === 'failed' && role === 'SUPER_ADMIN' && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => approveMut.mutate(row.id)}
                      >
                        Retry
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">
          page {page + 1} of {totalPages}
        </span>
        <div className="flex gap-1">
          <Button
            variant="outline"
            size="sm"
            disabled={page === 0}
            onClick={() => setParams({ ...params, page: page - 1 })}
          >
            Prev
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages - 1}
            onClick={() => setParams({ ...params, page: page + 1 })}
          >
            Next
          </Button>
        </div>
      </div>

      {refundTarget && (
        <RefundDialog
          open={!!refundTarget}
          onOpenChange={(o) => !o && setRefundTarget(null)}
          invoiceId={refundTarget.invoiceId}
          defaultAmountEur={refundTarget.amountEur}
          workspaceName={refundTarget.workspaceName}
          role={role}
        />
      )}
    </div>
  );
}
