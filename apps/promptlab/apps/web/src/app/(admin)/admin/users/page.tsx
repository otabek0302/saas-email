'use client';

import { Users } from 'lucide-react';
import { UsersTable } from '@/features/admin/components/UsersTable';

/**
 * /admin/users — TR-SCR-36 (TASK-113).
 *
 * Cross-workspace user list with search + role/status filters and
 * pagination. Row click opens the detail page.
 */
export default function AdminUsersListPage() {
  return (
    <main className="container mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 lg:px-8">
      <header className="space-y-1">
        <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
          /admin · users
        </p>
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
          <Users className="h-6 w-6 text-primary" />
          Users
        </h1>
        <p className="text-sm text-muted-foreground">
          Every PromptLab identity. Suspend, reset password, delete with
          typed-confirm. All actions audit-logged inline.
        </p>
      </header>

      <UsersTable />
    </main>
  );
}
