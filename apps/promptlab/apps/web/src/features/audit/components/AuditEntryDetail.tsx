'use client';

import * as React from 'react';
import {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
} from '@/components/ui/accordion';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useAuditEntry } from '../hooks/use-audit';

interface AuditEntryDetailProps {
  entryId: string | null;
}

/**
 * Side-panel detail view for a single audit entry. Renders the full payload
 * as a collapsible JSON tree (using shadcn Accordion per acceptance
 * criteria) and exposes the hash-chain link for tamper-evidence inspection.
 */
export function AuditEntryDetail({ entryId }: AuditEntryDetailProps) {
  const { data: entry, isLoading } = useAuditEntry(entryId);

  if (!entryId) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center text-sm text-muted-foreground">
        <p>Select an audit entry to inspect.</p>
      </div>
    );
  }

  if (isLoading || !entry) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center text-sm text-muted-foreground">
        <p>Loading entry…</p>
      </div>
    );
  }

  return (
    <ScrollArea className="h-full">
      <div className="space-y-5 p-5">
        <div className="space-y-1">
          <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
            {entry.id}
          </p>
          <h2 className="break-all text-base font-semibold text-foreground">
            {entry.action}
          </h2>
          <p className="text-xs text-muted-foreground">
            {new Date(entry.ts).toLocaleString()}
          </p>
        </div>

        <Separator />

        <dl className="grid grid-cols-3 gap-x-3 gap-y-2 text-xs">
          <dt className="col-span-1 text-muted-foreground">Actor</dt>
          <dd className="col-span-2 font-mono">{entry.actorLabel}</dd>

          <dt className="col-span-1 text-muted-foreground">Actor kind</dt>
          <dd className="col-span-2">
            <Badge variant="outline">{entry.actorKind}</Badge>
          </dd>

          <dt className="col-span-1 text-muted-foreground">Target</dt>
          <dd className="col-span-2 font-mono">
            {entry.targetType ? `${entry.targetType}: ${entry.targetLabel ?? entry.targetId ?? '—'}` : '—'}
          </dd>

          <dt className="col-span-1 text-muted-foreground">Workspace</dt>
          <dd className="col-span-2 font-mono">{entry.workspaceId ?? '—'}</dd>

          <dt className="col-span-1 text-muted-foreground">IP</dt>
          <dd className="col-span-2 font-mono">{entry.ip ?? '—'}</dd>

          <dt className="col-span-1 text-muted-foreground">User agent</dt>
          <dd className="col-span-2 break-all font-mono text-[10px]">
            {entry.userAgent ?? '—'}
          </dd>
        </dl>

        <Separator />

        <Accordion type="multiple" defaultValue={['payload']}>
          <AccordionItem value="payload">
            <AccordionTrigger>Payload</AccordionTrigger>
            <AccordionContent>
              <pre className="overflow-x-auto rounded-md bg-muted p-3 font-mono text-[11px] leading-relaxed">
                {JSON.stringify(entry.payload, null, 2)}
              </pre>
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="hash-chain">
            <AccordionTrigger>Hash chain</AccordionTrigger>
            <AccordionContent>
              <dl className="space-y-2 text-xs">
                <div>
                  <dt className="text-muted-foreground">Previous hash</dt>
                  <dd className="break-all font-mono text-[10px]">
                    {entry.prevHash ?? '— (genesis entry)'}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">This entry hash</dt>
                  <dd className="break-all font-mono text-[10px]">
                    {entry.hash}
                  </dd>
                </div>
              </dl>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </div>
    </ScrollArea>
  );
}
