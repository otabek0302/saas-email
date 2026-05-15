/**
 * Authenticated `/dashboard` page.
 *
 * Renders dashboard widgets: summary cards, trial banner, recent extracts,
 * quick actions. Providers (QueryClient, Theme, Tooltip, Toaster) come from
 * the (dashboard)/layout.tsx's <AppShellProviders/>; this page is a thin shell.
 */
import type { Metadata } from 'next';
import { DashboardView } from '@/features/dashboard/components/DashboardView';

export const metadata: Metadata = {
  title: 'Dashboard',
};

export default function AppDashboardPage() {
  return <DashboardView />;
}
