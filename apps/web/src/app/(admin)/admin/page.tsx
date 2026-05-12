'use client';

import Link from 'next/link';
import {
 Activity,
 BarChart3,
 CreditCard,
 Flag,
 ScrollText,
 Users,
 Building2,
 Plug,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { MrrSummaryCards } from '@/features/admin/components/MrrSummaryCards';
import { ConnectorHealthGrid } from '@/features/admin/components/ConnectorHealthGrid';

/**
 * /admin — Admin dashboard (TR-SCR-35, TASK-113).
 *
 * Layout:
 * 1. 4 SummaryCards (MRR, signups today, sync health, LLM cost MTD)
 * each with a Recharts sparkline.
 * 2. Live alerts panel
 * 3. Per-provider connector health grid (Gmail / MS365 / IMAP)
 * 4. Quick links to all 9 sub-pages
 *
 * RBAC: ADMIN role minimum. Enforced server-side via the API endpoints
 * and route-group middleware. SUPER_ADMIN-only widgets (e.g. analytics
 * page link) are visually demoted but not hidden — server returns 403 if
 * the user lacks the role.
 */
const QUICK_LINKS = [
 { href: '/admin/users', label: 'Users', icon: Users, hint: 'Search, suspend, reset' },
 { href: '/admin/workspaces', label: 'Workspaces', icon: Building2, hint: 'Plans, seats, status' },
 { href: '/admin/connectors', label: 'Connectors', icon: Plug, hint: 'Per-provider health' },
 { href: '/admin/billing', label: 'Billing ops', icon: CreditCard, hint: 'Refunds, retries' },
 { href: '/admin/audit', label: 'System audit', icon: ScrollText, hint: 'Tamper-evident' },
 { href: '/admin/analytics', label: 'Analytics', icon: BarChart3, hint: 'MRR, funnels (super-admin)' },
 { href: '/admin/feature-flags', label: 'Feature flags', icon: Flag, hint: 'Scoped rollouts' },
];

export default function AdminDashboardPage() {
 return (
 <main className="container mx-auto flex max-w-7xl flex-col gap-8 px-4 py-8 lg:px-8">
 <header className="space-y-1">
 <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
 /admin · operations
 </p>
 <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-foreground">
 <Activity className="h-6 w-6 text-primary" />
 Admin dashboard
 </h1>
 <p className="text-sm text-muted-foreground">
 Live operational snapshot of PromptLab. Numbers refresh every 60s.
 </p>
 </header>

 <MrrSummaryCards />

 <section className="space-y-3">
 <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
 Connector health
 </h2>
 <ConnectorHealthGrid />
 </section>

 <section className="space-y-3">
 <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
 Operations surfaces
 </h2>
 <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
 {QUICK_LINKS.map(({ href, label, icon: Icon, hint }) => (
 <Link key={href} href={href} className="block">
 <Card className="hover:">
 <CardContent className="flex items-start gap-3 p-4">
 <Icon className="mt-0.5 h-5 w-5 text-primary" />
 <div className="space-y-0.5">
 <p className="text-sm font-semibold">{label}</p>
 <p className="text-xs text-muted-foreground">{hint}</p>
 </div>
 </CardContent>
 </Card>
 </Link>
 ))}
 </div>
 </section>
 </main>
 );
}
