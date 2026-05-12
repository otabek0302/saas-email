'use client';

import * as React from 'react';
import { Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  SuperAdminApprovalGate,
  refundNeedsSuperAdmin,
} from './SuperAdminApprovalGate';
import { useProposeRefund } from '../hooks/use-admin-users';

interface RefundDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  invoiceId: string;
  defaultAmountEur: number;
  workspaceName: string;
  /** Acting admin's role — controls the SuperAdminApprovalGate. */
  role: 'ADMIN' | 'SUPER_ADMIN' | 'OWNER';
}

/**
 * Refund proposal dialog.
 *
 * Acceptance (TASK-113):
 * - Refund dialog with reason field
 * - SuperAdminApprovalGate for refunds >€500
 * - 2-step: ADMIN proposes → SUPER_ADMIN approves
 */
export function RefundDialog({
  open,
  onOpenChange,
  invoiceId,
  defaultAmountEur,
  workspaceName,
  role,
}: RefundDialogProps) {
  const [amount, setAmount] = React.useState<number>(defaultAmountEur);
  const [reason, setReason] = React.useState('');
  const mut = useProposeRefund();

  React.useEffect(() => {
    if (!open) {
      setAmount(defaultAmountEur);
      setReason('');
    }
  }, [open, defaultAmountEur]);

  const needsSuperAdmin = refundNeedsSuperAdmin(amount);
  const canPropose = role === 'ADMIN' && needsSuperAdmin;
  const canExecuteDirectly = role === 'SUPER_ADMIN' || role === 'OWNER' || !needsSuperAdmin;
  const submitDisabled =
    reason.trim().length < 10 || amount <= 0 || mut.isPending;

  const handleSubmit = async () => {
    await mut.mutateAsync({ invoiceId, amountEur: amount, reason });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Refund {workspaceName}</DialogTitle>
          <DialogDescription>
            Invoice <code className="font-mono text-xs">{invoiceId}</code>
            {' · '}refunds appear immediately in the audit log.
          </DialogDescription>
        </DialogHeader>

        <SuperAdminApprovalGate
          role={role}
          active={needsSuperAdmin}
          reason="Refunds over €500 require a second SUPER_ADMIN approval"
        >
          <div className="space-y-3 p-3">
            <div className="space-y-1.5">
              <Label htmlFor="refund-amount">Amount (EUR)</Label>
              <Input
                id="refund-amount"
                type="number"
                min={0}
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="refund-reason">Reason</Label>
              <Textarea
                id="refund-reason"
                rows={4}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. service outage 2026-05-10; ticket #4421"
              />
              <p className="text-[10px] text-muted-foreground">
                Minimum 10 characters. Stored in audit log + invoice notes.
              </p>
            </div>
          </div>
        </SuperAdminApprovalGate>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant={canExecuteDirectly ? 'destructive' : 'default'}
            disabled={submitDisabled}
            onClick={handleSubmit}
          >
            {mut.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            {canPropose
              ? 'Propose refund'
              : canExecuteDirectly
                ? 'Issue refund'
                : 'Submit'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
