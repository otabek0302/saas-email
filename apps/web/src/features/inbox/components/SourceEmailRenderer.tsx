'use client';

/**
 * SourceEmailRenderer — XSS-safe render of the original supplier email.
 *
 * HARD CONTRACT (worker spec §4): body_html MUST be sanitized via
 * DOMPurify before render. We use `isomorphic-dompurify` so the call
 * works in both SSR (server pre-render) and CSR (subsequent navigations).
 * Falls back to body_text when HTML is missing.
 */
import DOMPurify from 'isomorphic-dompurify';
import { useMemo } from 'react';
import type { SourceEmail } from '../types';

interface SourceEmailRendererProps {
  email: SourceEmail;
}

// Allow basic formatting + tables / links — block scripts, styles, iframes.
const SANITIZER_CONFIG = {
  ALLOWED_TAGS: [
    'a', 'b', 'i', 'em', 'strong', 'p', 'br', 'ul', 'ol', 'li',
    'blockquote', 'pre', 'code', 'table', 'thead', 'tbody', 'tr', 'td', 'th',
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'span', 'div', 'hr', 'img',
  ],
  ALLOWED_ATTR: ['href', 'src', 'alt', 'title', 'target', 'rel', 'colspan', 'rowspan'],
  ALLOW_DATA_ATTR: false,
  FORBID_ATTR: ['style', 'onload', 'onerror', 'onclick'],
  FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form'],
};

export function SourceEmailRenderer({ email }: SourceEmailRendererProps) {
  const safeHtml = useMemo(() => {
    if (!email.body_html) return null;
    return DOMPurify.sanitize(email.body_html, SANITIZER_CONFIG);
  }, [email.body_html]);

  return (
    <section
      aria-label="Source email"
      className="space-y-3 rounded-lg border border-border bg-muted/30 p-4"
    >
      <header className="space-y-1 border-b border-border pb-3 text-xs">
        <dl className="grid grid-cols-[5rem_1fr] gap-x-2 gap-y-1 text-muted-foreground">
          <dt>From</dt>
          <dd className="text-foreground">{email.from || '—'}</dd>
          <dt>To</dt>
          <dd className="text-foreground">{(email.to ?? []).join(', ') || '—'}</dd>
          <dt>Subject</dt>
          <dd className="font-medium text-foreground">{email.subject || '(no subject)'}</dd>
        </dl>
      </header>
      {safeHtml ? (
        <article
          className="prose prose-sm max-w-none text-sm text-foreground prose-a:text-primary"
          // safeHtml is run through DOMPurify above — XSS-mitigated.
          dangerouslySetInnerHTML={{ __html: safeHtml }}
        />
      ) : (
        <article className="text-sm text-foreground">
          <pre className="whitespace-pre-wrap font-sans text-sm text-foreground">
            {email.body_text ?? 'No email body available.'}
          </pre>
        </article>
      )}
    </section>
  );
}
