import * as React from 'react';
import {
  Lock,
  Eye,
  KeyRound,
  ShieldCheck,
  Check,
  X,
  MapPin,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';

const PILLARS = [
  {
    icon: Eye,
    title: 'Read-only by contract',
    body: 'We request only the minimum scopes. Cannot send, modify, or delete.',
    chip: 'gmail.readonly',
  },
  {
    icon: Lock,
    title: 'Envelope encryption',
    body: 'Email bodies + OAuth tokens encrypted with per-workspace data keys.',
    chip: 'AES-256-GCM',
  },
  {
    icon: KeyRound,
    title: 'Audit-logged decrypt',
    body: 'Plaintext only exists briefly in extraction memory. Every read is recorded.',
    chip: 'retain_until: NULL',
  },
  {
    icon: MapPin,
    title: 'EU data residency',
    body: 'Postgres + object storage hosted in Frankfurt. SCCs ready for transfers.',
    chip: 'eu-central-1',
  },
];

const CAN_DO = [
  'Read inbox messages',
  'Extract structured fields',
  'Export to CSV / XLSX',
];

const CANNOT_DO = [
  'Send email on your behalf',
  'Modify or delete messages',
  'Store plaintext bodies long-term',
];

export function SecuritySection() {
  return (
    <section className="relative flex min-h-screen items-center overflow-hidden border-b">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(circle_at_50%_120%,hsl(var(--primary)/0.10),transparent_60%)]"
      />

      <div className="container mx-auto max-w-5xl px-4 py-20">
        <div className="mx-auto mb-12 max-w-2xl text-center">
          <Badge variant="outline" className="mb-3 gap-1.5 font-normal">
            <ShieldCheck className="h-3 w-3 text-primary" />
            Security &amp; compliance
          </Badge>
          <h2 className="text-balance text-3xl font-bold tracking-tight sm:text-4xl">
            Built to be boring.
          </h2>
          <p className="mt-3 text-balance text-sm text-muted-foreground sm:text-base">
            Read-only mailbox scopes, KMS envelope encryption on every byte, audit-logged decrypt, EU-resident data. The minimum amount of surface area we could ship.
          </p>
        </div>

        {/* 4 pillars — gap-px dividers for shadcn-style 1px lines */}
        <div className="grid grid-cols-1 gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-2">
          {PILLARS.map(({ icon: Icon, title, body, chip }) => (
            <div key={title} className="flex flex-col gap-3 bg-card p-5">
              <div className="flex items-center gap-3">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-primary/10 text-primary">
                  <Icon className="h-4 w-4" />
                </span>
                <h3 className="text-sm font-semibold tracking-tight">{title}</h3>
              </div>
              <p className="text-sm text-muted-foreground">{body}</p>
              <div className="inline-flex w-fit items-center gap-1.5 rounded border bg-muted/40 px-2 py-1 font-mono text-[10px] text-muted-foreground">
                <span className="h-1.5 w-1.5 rounded-full bg-success" />
                {chip}
              </div>
            </div>
          ))}
        </div>

        {/* CAN / CANNOT comparison */}
        <div className="mt-8 grid grid-cols-1 gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-2">
          <div className="space-y-3 bg-card p-5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-success">
              <Check className="h-3.5 w-3.5" />
              What PromptLab can do
            </div>
            <ul className="space-y-2">
              {CAN_DO.map((item) => (
                <li key={item} className="flex items-start gap-2 text-sm">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="space-y-3 bg-card p-5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-destructive">
              <X className="h-3.5 w-3.5" />
              What PromptLab cannot do
            </div>
            <ul className="space-y-2">
              {CANNOT_DO.map((item) => (
                <li key={item} className="flex items-start gap-2 text-sm">
                  <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-destructive" />
                  <span className="text-muted-foreground">{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
