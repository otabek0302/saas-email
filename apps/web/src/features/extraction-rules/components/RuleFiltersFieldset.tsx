'use client';

/**
 * Filters fieldset for the RuleBuilder.
 *
 * Holds:
 *   - Date range (from/to)
 *   - Sender domains (multi-input via Enter or comma)
 *   - Subject keywords (multi-input via Enter or comma)
 *   - Has-attachment tri-state (any / yes / no)
 */
import * as React from 'react';
import { X } from 'lucide-react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import type { RuleFilters } from '../types';

export interface RuleFiltersFieldsetProps {
  value: RuleFilters;
  onChange: (next: RuleFilters) => void;
}

export function RuleFiltersFieldset({
  value,
  onChange,
}: RuleFiltersFieldsetProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Filters</CardTitle>
        <CardDescription>
          Narrow which messages this rule applies to. Empty filters match
          every message in the connected mailboxes.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <DateRangeRow value={value} onChange={onChange} />
        <SenderDomainsRow value={value} onChange={onChange} />
        <SubjectKeywordsRow value={value} onChange={onChange} />
        <HasAttachmentRow value={value} onChange={onChange} />
      </CardContent>
    </Card>
  );
}

// ─── Date range ──────────────────────────────────────────────────────

function DateRangeRow({
  value,
  onChange,
}: {
  value: RuleFilters;
  onChange: (next: RuleFilters) => void;
}) {
  const from = value.dateRange?.from ?? '';
  const to = value.dateRange?.to ?? '';
  const set = (patch: { from?: string | null; to?: string | null }) => {
    onChange({
      ...value,
      dateRange: {
        from: patch.from !== undefined ? patch.from : value.dateRange?.from ?? null,
        to: patch.to !== undefined ? patch.to : value.dateRange?.to ?? null,
      },
    });
  };
  return (
    <div className="flex flex-col gap-2">
      <Label className="text-xs uppercase tracking-wide text-muted-foreground">
        Date range
      </Label>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <Label htmlFor="filter-date-from" className="text-xs">
            From
          </Label>
          <Input
            id="filter-date-from"
            type="date"
            value={from}
            onChange={(e) => set({ from: e.target.value || null })}
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="filter-date-to" className="text-xs">
            To
          </Label>
          <Input
            id="filter-date-to"
            type="date"
            value={to}
            onChange={(e) => set({ to: e.target.value || null })}
          />
        </div>
      </div>
    </div>
  );
}

// ─── Multi-input rows ────────────────────────────────────────────────

interface MultiInputProps {
  id: string;
  label: string;
  placeholder: string;
  values: string[];
  onChange: (next: string[]) => void;
}

function MultiInput({
  id,
  label,
  placeholder,
  values,
  onChange,
}: MultiInputProps) {
  const [draft, setDraft] = React.useState('');

  const commit = (raw: string) => {
    const items = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (items.length === 0) return;
    const merged = Array.from(new Set([...values, ...items]));
    onChange(merged);
    setDraft('');
  };

  const remove = (item: string) => {
    onChange(values.filter((v) => v !== item));
  };

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id} className="text-xs uppercase tracking-wide text-muted-foreground">
        {label}
      </Label>
      <Input
        id={id}
        value={draft}
        placeholder={placeholder}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault();
            commit(draft);
          }
          if (e.key === 'Backspace' && draft === '' && values.length > 0) {
            // Quick removal of the last chip via backspace on empty input.
            const last = values[values.length - 1];
            if (last) remove(last);
          }
        }}
        onBlur={() => {
          if (draft.trim()) commit(draft);
        }}
      />
      {values.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {values.map((v) => (
            <Badge key={v} variant="secondary" className="gap-1 pr-1">
              <span className="text-xs">{v}</span>
              <button
                type="button"
                aria-label={`Remove ${v}`}
                onClick={() => remove(v)}
                className="rounded-full p-0.5 hover:bg-muted-foreground/20"
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function SenderDomainsRow({
  value,
  onChange,
}: {
  value: RuleFilters;
  onChange: (next: RuleFilters) => void;
}) {
  return (
    <MultiInput
      id="filter-sender-domains"
      label="Sender domains"
      placeholder="acme.com, supplier.io (press Enter)"
      values={value.senderDomains}
      onChange={(next) => onChange({ ...value, senderDomains: next })}
    />
  );
}

function SubjectKeywordsRow({
  value,
  onChange,
}: {
  value: RuleFilters;
  onChange: (next: RuleFilters) => void;
}) {
  return (
    <MultiInput
      id="filter-subject-keywords"
      label="Subject keywords"
      placeholder="invoice, PO #, order (press Enter)"
      values={value.subjectKeywords}
      onChange={(next) => onChange({ ...value, subjectKeywords: next })}
    />
  );
}

// ─── Attachment tri-state ────────────────────────────────────────────

function HasAttachmentRow({
  value,
  onChange,
}: {
  value: RuleFilters;
  onChange: (next: RuleFilters) => void;
}) {
  const current = value.hasAttachment;
  const options: Array<{ label: string; value: boolean | null }> = [
    { label: 'Any', value: null },
    { label: 'Has attachment', value: true },
    { label: 'No attachment', value: false },
  ];
  return (
    <div className="flex flex-col gap-2">
      <Label className="text-xs uppercase tracking-wide text-muted-foreground">
        Attachments
      </Label>
      <div role="radiogroup" className="flex flex-wrap gap-2">
        {options.map((opt) => {
          const active = current === opt.value;
          return (
            <button
              key={String(opt.value)}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange({ ...value, hasAttachment: opt.value })}
              className={
                active
                  ? 'inline-flex items-center rounded-md border border-primary bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary'
                  : 'inline-flex items-center rounded-md border border-border/60 bg-background px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted'
              }
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
