'use client';

import * as React from 'react';
import { Loader2, Plus } from 'lucide-react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import {
  useDeleteFeatureFlag,
  useFeatureFlags,
  useUpsertFeatureFlag,
} from '../hooks/use-feature-flags';
import { FeatureFlagDialog } from './FeatureFlagDialog';
import type { FeatureFlag } from '../api/client';

export function FeatureFlagTable() {
  const { data: flags = [], isLoading } = useFeatureFlags();
  const upsertMut = useUpsertFeatureFlag();
  const deleteMut = useDeleteFeatureFlag();

  const [dialogState, setDialogState] = React.useState<
    { mode: 'create' } | { mode: 'edit'; flag: FeatureFlag } | null
  >(null);

  const toggleEnabled = (flag: FeatureFlag, next: boolean) => {
    upsertMut.mutate({ ...flag, enabled: next });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Feature flags
          </h2>
          <p className="text-xs text-muted-foreground">
            Scope: global · plan · workspace · user. All writes are audit-logged.
          </p>
        </div>
        <Button onClick={() => setDialogState({ mode: 'create' })} size="sm">
          <Plus className="h-3.5 w-3.5" />
          New flag
        </Button>
      </div>

      <div className="overflow-hidden rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Key</TableHead>
              <TableHead>Scope</TableHead>
              <TableHead>Scope value</TableHead>
              <TableHead>Description</TableHead>
              <TableHead className="w-24 text-right">Enabled</TableHead>
              <TableHead className="w-32" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={6} className="py-12 text-center text-sm text-muted-foreground">
                  <Loader2 className="mx-auto h-4 w-4 animate-spin" />
                </TableCell>
              </TableRow>
            ) : flags.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="py-12 text-center text-sm text-muted-foreground">
                  No feature flags configured.
                </TableCell>
              </TableRow>
            ) : (
              flags.map((flag) => (
                <TableRow key={`${flag.key}|${flag.scope}|${flag.scopeValue ?? ''}`}>
                  <TableCell className="font-mono text-xs">{flag.key}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className="text-[10px] uppercase">
                      {flag.scope}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {flag.scopeValue ?? '—'}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {flag.description}
                  </TableCell>
                  <TableCell className="text-right">
                    <Switch
                      checked={flag.enabled}
                      onCheckedChange={(c) => toggleEnabled(flag, c)}
                      aria-label={`Toggle ${flag.key}`}
                    />
                  </TableCell>
                  <TableCell className="space-x-1 text-right">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setDialogState({ mode: 'edit', flag })}
                    >
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        if (
                          typeof window !== 'undefined' &&
                          window.confirm(`Delete flag "${flag.key}"?`)
                        ) {
                          deleteMut.mutate(flag.key);
                        }
                      }}
                    >
                      Delete
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {dialogState && (
        <FeatureFlagDialog
          open
          mode={dialogState.mode}
          initial={dialogState.mode === 'edit' ? dialogState.flag : null}
          onOpenChange={(o) => !o && setDialogState(null)}
        />
      )}
    </div>
  );
}
