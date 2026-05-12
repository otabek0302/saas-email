import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { UserDetailCard } from '@/features/admin/components/UserDetailCard';

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ci?: string }>;
}

/**
 * /admin/users/[id] — TR-SCR-37 (TASK-113).
 *
 * Detail page for a single user. RBAC + compliance_investigation flag
 * controls whether raw extracted data is visible.
 *
 * In production the flag value comes from a server-side feature-flag
 * provider. For now we read it from the URL `?ci=1` to ease admin QA;
 * the flag check is mirrored in the API client when it ships (TASK-112).
 */
export default async function AdminUserDetailPage({
  params,
  searchParams,
}: PageProps) {
  const { id } = await params;
  const { ci } = await searchParams;
  const complianceInvestigation = ci === '1';

  return (
    <main className="container mx-auto flex max-w-4xl flex-col gap-6 px-4 py-8 lg:px-8">
      <header className="space-y-1">
        <Link
          href="/admin/users"
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft className="h-3 w-3" />
          All users
        </Link>
        <h1 className="text-2xl font-bold tracking-tight">User detail</h1>
      </header>

      <UserDetailCard
        userId={id}
        complianceInvestigation={complianceInvestigation}
      />
    </main>
  );
}
