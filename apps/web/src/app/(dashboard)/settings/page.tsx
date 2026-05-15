'use client';

/**
 * Settings index — entry hub for the workspace + account configuration pages.
 *
 * Lists every settings surface as a navigable card. Profile redirects to the
 * new `/profile/*` route group owned by the profile-migration agent; this
 * page only links to it so users always land on the new surface.
 */

import * as React from 'react';
import Link from 'next/link';
import { AuthPageProviders } from '@/features/auth/components/AuthPageProviders';
import { cn } from '@/shared/lib/utils';
import { SettingsPageShell } from './_components/settings-page-shell';

interface SettingsLink {
  href: string;
  label: string;
  description: string;
  group: 'account' | 'product' | 'security';
}

const LINKS: SettingsLink[] = [
  {
    href: '/profile/edit',
    label: 'Profile',
    description: 'Name, time zone, and notification preferences.',
    group: 'account',
  },
  {
    href: '/settings/workspace',
    label: 'Workspace',
    description: 'Edit name and AI-extraction defaults.',
    group: 'account',
  },
  {
    href: '/settings/password',
    label: 'Password',
    description: 'Change your password and sign out other sessions.',
    group: 'security',
  },
  {
    href: '/integrations',
    label: 'Integrations',
    description: 'Connect Gmail, Microsoft 365, or IMAP mailboxes.',
    group: 'product',
  },
  {
    href: '/billing',
    label: 'Billing',
    description: 'View your plan and manage your subscription.',
    group: 'product',
  },
];

const GROUP_LABELS: Record<SettingsLink['group'], string> = {
  account: 'Account',
  product: 'Product',
  security: 'Security',
};

function SettingsIndexInner() {
  const grouped = React.useMemo(() => {
    const out: Record<SettingsLink['group'], SettingsLink[]> = {
      account: [],
      product: [],
      security: [],
    };
    for (const link of LINKS) {
      out[link.group] = [...out[link.group], link];
    }
    return out;
  }, []);

  return (
    <SettingsPageShell
      title="Settings"
      description="Configure your account, security, and workspace from one place."
      breadcrumb={[
        { href: '/dashboard', label: 'Dashboard' },
        { label: 'Settings' },
      ]}
    >
      <div className="flex flex-col gap-6">
        {(['account', 'security', 'product'] as const).map((group) => (
          <section key={group} className="flex flex-col gap-2">
            <h2 className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              {GROUP_LABELS[group]}
            </h2>
            <ul className="flex flex-col">
              {grouped[group].map((link, i) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className={cn(
                      'group flex items-start justify-between gap-4 py-3 transition-colors',
                      'hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none',
                      i < grouped[group].length - 1 && 'border-b',
                    )}
                  >
                    <div className="flex flex-col gap-0.5">
                      <span className="text-sm font-medium text-foreground">
                        {link.label}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {link.description}
                      </span>
                    </div>
                    <span className="text-muted-foreground transition-colors group-hover:text-foreground">→</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </SettingsPageShell>
  );
}

export default function SettingsIndexPage() {
  return (
    <AuthPageProviders>
      <SettingsIndexInner />
    </AuthPageProviders>
  );
}
