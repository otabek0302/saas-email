import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { WorkspaceDetailCard } from '@/features/admin/components/WorkspaceDetailCard';

interface PageProps {
  params: Promise<{ id: string }>;
}

/**
 * /admin/workspaces/[id] — TR-SCR-39 (TASK-113).
 */
export default async function AdminWorkspaceDetailPage({ params }: PageProps) {
  const { id } = await params;

  return (
    <main className="container mx-auto flex max-w-4xl flex-col gap-6 px-4 py-8 lg:px-8">
      <header className="space-y-1">
        <Link
          href="/admin/workspaces"
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft className="h-3 w-3" />
          All workspaces
        </Link>
        <h1 className="text-2xl font-bold tracking-tight">Workspace detail</h1>
      </header>

      <WorkspaceDetailCard workspaceId={id} />
    </main>
  );
}
