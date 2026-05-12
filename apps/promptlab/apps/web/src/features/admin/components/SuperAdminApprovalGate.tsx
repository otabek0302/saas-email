'use client';

import * as React from 'react';
import { ShieldCheck, Lock } from 'lucide-react';
import { cn } from '@/shared/lib/utils';

interface SuperAdminApprovalGateProps {
  /**
   * The acting admin's role. When NOT 'SUPER_ADMIN', this gate blocks
   * `children` from receiving clicks (renders an overlay with a lock).
   */
  role: 'ADMIN' | 'SUPER_ADMIN' | 'OWNER';
  /** Should the gate apply? E.g. refund amount > 500 EUR. */
  active: boolean;
  /** A human label for the block (e.g. "Refunds over €500"). */
  reason: string;
  children: React.ReactNode;
  className?: string;
}

/**
 * Two-step super-admin approval gate.
 *
 * Acceptance (TASK-113): "Refund dialog enforces 2-step super-admin
 * approval for >€500 (2-step: ADMIN proposes → SUPER_ADMIN approves)".
 *
 * - Admins see the children rendered with an overlay explaining they can
 *   only PROPOSE — the action button is disabled, but the form can be
 *   submitted via a `propose` flow (parent decides).
 * - Super-admins see the children unchanged.
 */
export const SuperAdminApprovalGate: React.FC<SuperAdminApprovalGateProps> = ({
  role,
  active,
  reason,
  children,
  className,
}) => {
  const isBlocked = active && role !== 'SUPER_ADMIN';

  return (
    <div
      className={cn(
        'relative rounded-md border',
        isBlocked && 'border-warning/50 bg-warning/5',
        !isBlocked && 'border-transparent',
        className,
      )}
    >
      {isBlocked && (
        <div className="border-b border-warning/50 bg-warning/10 px-3 py-2 text-xs">
          <p className="flex items-center gap-1.5 font-medium">
            <Lock className="h-3.5 w-3.5 text-warning" />
            Super admin approval required
          </p>
          <p className="mt-0.5 text-muted-foreground">
            {reason}. As an admin you can propose this action; a super admin
            must approve it before it executes.
          </p>
        </div>
      )}
      {!isBlocked && role === 'SUPER_ADMIN' && active && (
        <div className="border-b border-success/50 bg-success/10 px-3 py-2 text-xs">
          <p className="flex items-center gap-1.5 font-medium">
            <ShieldCheck className="h-3.5 w-3.5 text-success" />
            Super admin override active
          </p>
          <p className="mt-0.5 text-muted-foreground">
            You may execute this directly. The action is logged with your
            user id as the second approver.
          </p>
        </div>
      )}
      <div className={cn(isBlocked && 'pointer-events-none')}>{children}</div>
    </div>
  );
};

/** Helper hook to determine if a refund needs SUPER_ADMIN approval. */
export const refundNeedsSuperAdmin = (amountEur: number): boolean =>
  amountEur > 500;
