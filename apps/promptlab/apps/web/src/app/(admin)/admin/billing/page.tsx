'use client';

import { CreditCard } from 'lucide-react';
import { BillingOpsCard } from '@/features/admin/components/BillingOpsCard';

/**
 * /admin/billing — TR-SCR-41 (TASK-113).
 *
 * Billing operations: filter invoices, propose refunds, retry failed
 * charges. Refund flow enforces SUPER_ADMIN approval for amounts > €500.
 *
 * The acting admin's role comes from the auth context provider. We pull
 * it from a cookie hint here as a temporary bridge until the auth context
 * provider ships (TASK-013). Defaults to "ADMIN" so the 2-step flow is
 * exercised by default.
 */
function getActingRole(): 'ADMIN' | 'SUPER_ADMIN' | 'OWNER' {
  if (typeof document === 'undefined') return 'ADMIN';
  const cookie = document.cookie
    .split(';')
    .find((c) => c.trim().startsWith('plab.role='));
  const value = cookie?.split('=')[1];
  if (value === 'SUPER_ADMIN' || value === 'OWNER') return value;
  return 'ADMIN';
}

export default function AdminBillingPage() {
  const role = typeof window === 'undefined' ? 'ADMIN' : getActingRole();

  return (
    <main className="container mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 lg:px-8">
      <header className="space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
          /admin · billing
        </p>
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
          <CreditCard className="h-6 w-6 text-primary" />
          Billing operations
        </h1>
        <p className="text-sm text-muted-foreground">
          Invoices, refunds, retries. Refunds &gt; €500 require a second
          SUPER_ADMIN approval — proposals stay in <code>pending_approval</code> until confirmed.
        </p>
      </header>

      <BillingOpsCard role={role} />
    </main>
  );
}
