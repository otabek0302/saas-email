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
      <div className="flex flex-col gap-8">
        {(['account', 'security', 'product'] as const).map((group) => (
          <section key={group} className="flex flex-col gap-3">
            <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
              {GROUP_LABELS[group]}
            </h2>
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {grouped[group].map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="group flex h-full flex-col gap-1 rounded-md border border-border bg-card p-4 transition hover:border-foreground/30 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="text-sm font-semibold text-foreground group-hover:underline">
                      {link.label}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {link.description}
                    </span>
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
