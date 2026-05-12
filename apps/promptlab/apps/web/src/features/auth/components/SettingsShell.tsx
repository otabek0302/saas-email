'use client';

/**
 * Local shell for `/settings/*` pages.
 *
 * Renders a page heading + breadcrumb + content card. Owned by this slice
 * because the global (app) layout (with sidebar/topbar) is owned by
 * builder-7-design. This shell composes inside whatever they ship.
 */

import * as React from 'react';
import Link from 'next/link';

interface Props {
 title: string;
 description?: string;
 breadcrumb?: Array<{ href?: string; label: string }>;
 actions?: React.ReactNode;
 children: React.ReactNode;
}

export function SettingsShell({ title, description, breadcrumb, actions, children }: Props) {
 return (
 <div className="container mx-auto flex flex-col gap-6 py-8 max-w-3xl">
 {breadcrumb && breadcrumb.length > 0 ? (
 <nav aria-label="Breadcrumb">
 <ol className="flex items-center gap-1.5 text-xs text-muted-foreground">
 {breadcrumb.map((b, i) => (
 <li key={`${b.label}-${i}`} className="flex items-center gap-1.5">
 {b.href ? (
 <Link
 href={b.href}
 className="hover:text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
 >
 {b.label}
 </Link>
 ) : (
 <span aria-current="page" className="text-foreground">
 {b.label}
 </span>
 )}
 {i < breadcrumb.length - 1 ? <span aria-hidden>/</span> : null}
 </li>
 ))}
 </ol>
 </nav>
 ) : null}

 <header className="flex flex-wrap items-start justify-between gap-3">
 <div>
 <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
 {title}
 </h1>
 {description ? (
 <p className="mt-1 text-sm text-muted-foreground">{description}</p>
 ) : null}
 </div>
 {actions}
 </header>

 <section className="rounded-lg border border-border bg-card p-6">
 {children}
 </section>
 </div>
 );
}
