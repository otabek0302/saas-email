import * as React from 'react';
import { Lock, Eye, KeyRound, ShieldCheck } from 'lucide-react';

const PILLARS = [
  {
    icon: Eye,
    title: 'Read-only by contract',
    body: 'Only gmail.readonly / Mail.Read / IMAP IDLE scopes. Cannot send, modify, or delete.',
  },
  {
    icon: Lock,
    title: 'Envelope encryption',
    body: 'Email bodies encrypted with per-workspace data keys, wrapped by AWS KMS.',
  },
  {
    icon: KeyRound,
    title: 'OAuth tokens in KMS',
    body: 'Refresh tokens never reach app servers in plaintext. Unwrapped inside sync worker.',
  },
  {
    icon: ShieldCheck,
    title: 'GDPR + SOC 2',
    body: 'Article 17 deletion with 7-day grace. Article 20 portability. DPA + SCCs on request.',
  },
];

export function SecuritySection() {
  return (
    <section className="border-y bg-muted/30">
      <div className="container mx-auto max-w-5xl px-4 py-12">
        <div className="mb-8 max-w-xl">
          <h2 className="text-xl font-semibold tracking-tight">Security by default</h2>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Read-only mailbox access, KMS envelope encryption, audit-logged decryption.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-2">
          {PILLARS.map(({ icon: Icon, title, body }) => (
            <div key={title} className="flex gap-3 bg-background p-4">
              <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              <div className="space-y-0.5">
                <h3 className="text-sm font-medium">{title}</h3>
                <p className="text-xs text-muted-foreground">{body}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
