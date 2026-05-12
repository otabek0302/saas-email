import * as React from 'react';
import {
  Brain,
  Filter,
  GitBranch,
  Globe,
  KeyRound,
  Layers,
  LineChart,
  Mail,
  ShieldCheck,
  Sparkles,
  Workflow,
  Zap,
} from 'lucide-react';

const FEATURES = [
  {
    icon: Mail,
    title: 'Universal mailbox connectors',
    body: 'Gmail, Microsoft 365, generic IMAP. OAuth where it exists; app password where it does not.',
  },
  {
    icon: Brain,
    title: 'Schema-aware extraction',
    body: 'AI extracts POs, RFQs, invoices, and quotes into typed columns with field-level confidence.',
  },
  {
    icon: Filter,
    title: 'Review workflow',
    body: 'Confidence threshold is configurable. Low-confidence rows go to a reviewer queue with the source email.',
  },
  {
    icon: GitBranch,
    title: 'Bulk operations',
    body: 'Confirm, reject, or reparse hundreds of records at once. Edits stay in history.',
  },
  {
    icon: Layers,
    title: '14-column extracted table',
    body: 'Full-text search, side-panel drilldown, attachment preview, currency normalization.',
  },
  {
    icon: Workflow,
    title: 'Webhook + REST APIs',
    body: 'Pipe extracted records into your ERP. Real-time event sink + paginated REST list.',
  },
  {
    icon: LineChart,
    title: 'Reporting + analytics',
    body: 'MRR-style usage rollups by supplier, product, and SKU. Trend lines built in.',
  },
  {
    icon: KeyRound,
    title: 'Workspace SSO + RBAC',
    body: 'Roles: Owner / Admin / Reviewer / Member. Tamper-evident audit log for every action.',
  },
  {
    icon: Globe,
    title: 'EU-resident infra',
    body: 'Data hosted in Frankfurt by default. EU SCCs ready for non-EU data processors.',
  },
  {
    icon: ShieldCheck,
    title: 'KMS-encrypted bodies',
    body: 'Raw email bodies are envelope-encrypted via AWS KMS. Decrypted only on demand.',
  },
  {
    icon: Sparkles,
    title: 'Eval harness',
    body: 'Built-in regression suite measures extraction accuracy on every model upgrade.',
  },
  {
    icon: Zap,
    title: 'Cost cap + reparse',
    body: 'Per-workspace LLM budget. Reparse with a different model when accuracy lags.',
  },
];

export function FeatureGrid() {
  return (
    <section className="container mx-auto max-w-5xl px-4 py-12">
      <div className="mb-8 max-w-xl">
        <h2 className="text-xl font-semibold tracking-tight">Everything you need</h2>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Read-only mailbox connectors, AI extraction with confidence scoring, review workflows, and exports — built for procurement teams.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map(({ icon: Icon, title, body }) => (
          <div key={title} className="flex items-start gap-3">
            <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
            <div className="space-y-0.5">
              <h3 className="text-sm font-medium leading-tight">{title}</h3>
              <p className="text-xs leading-relaxed text-muted-foreground">{body}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
