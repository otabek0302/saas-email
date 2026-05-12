import * as React from 'react';
import Link from 'next/link';

const SECTIONS = [
  {
    title: 'Product',
    links: [
      { href: '/features', label: 'Features' },
      { href: '/pricing', label: 'Pricing' },
      { href: '/security', label: 'Security' },
    ],
  },
  {
    title: 'Resources',
    links: [
      { href: 'https://blog.trypromptlab.com', label: 'Blog' },
      { href: 'https://docs.trypromptlab.com', label: 'Docs' },
      { href: '/contact', label: 'Contact' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { href: '/privacy', label: 'Privacy' },
      { href: '/terms', label: 'Terms' },
      { href: '/security', label: 'Compliance' },
    ],
  },
];

/**
 * Site footer.
 *
 * Acceptance (TASK-140): "Footer with links to features, pricing,
 * security, privacy, terms, blog, contact".
 */
export function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className="border-t">
      <div className="container mx-auto max-w-5xl px-4 py-8">
        <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
          <div className="col-span-2 sm:col-span-1">
            <Link href="/" className="text-sm font-semibold tracking-tight">
              PromptLab
            </Link>
            <p className="mt-1.5 max-w-xs text-xs text-muted-foreground">
              AI-parsed supplier emails, ready to ship.
            </p>
          </div>
          {SECTIONS.map((section) => (
            <div key={section.title}>
              <p className="text-xs font-medium text-foreground">{section.title}</p>
              <ul className="mt-2 space-y-1.5">
                {section.links.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="text-xs text-muted-foreground hover:text-foreground"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-6 flex flex-col items-start justify-between gap-1 border-t pt-4 text-xs text-muted-foreground sm:flex-row sm:items-center">
          <p>© {year} PromptLab Labs Ltd.</p>
          <p>Made in EU · Frankfurt (eu-central-1)</p>
        </div>
      </div>
    </footer>
  );
}
