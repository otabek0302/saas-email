'use client';

import * as React from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { X } from 'lucide-react';
import type {
  AuditActionType,
  AuditFilters,
  AuditTargetType,
  AuditActorKind,
} from '../api/client';

interface AuditFilterBarProps {
  value: AuditFilters;
  onChange: (next: AuditFilters) => void;
  showActorFilter?: boolean; // hide on /audit (self) since it's always the current user
}

const ACTION_OPTIONS: AuditActionType[] = [
  'auth.signin',
  'auth.signout',
  'auth.mfa.enabled',
  'connector.added',
  'connector.removed',
  'connector.sync.failed',
  'record.created',
  'record.confirmed',
  'record.rejected',
  'record.edited',
  'export.created',
  'export.downloaded',
  'workspace.member.invited',
  'workspace.member.removed',
  'workspace.deleted',
  'account.deletion.requested',
  'account.deletion.restored',
  'admin.user.suspended',
  'admin.refund.proposed',
  'admin.refund.approved',
  'admin.feature_flag.toggled',
];

const TARGET_OPTIONS: AuditTargetType[] = [
  'user',
  'workspace',
  'connector',
  'record',
  'export',
  'invite',
  'feature_flag',
  'subscription',
];

const ACTOR_KIND_OPTIONS: AuditActorKind[] = [
  'user',
  'system',
  'admin',
  'connector',
];

const ALL = '__all__';

export function AuditFilterBar({
  value,
  onChange,
  showActorFilter = true,
}: AuditFilterBarProps) {
  const update = React.useCallback(
    (patch: Partial<AuditFilters>) => onChange({ ...value, ...patch, page: 0 }),
    [value, onChange],
  );

  const clear = React.useCallback(() => {
    onChange({ page: 0, pageSize: value.pageSize ?? 50 });
  }, [onChange, value.pageSize]);

  const hasActiveFilters =
    !!value.action ||
    !!value.targetType ||
    !!value.actorKind ||
    !!value.from ||
    !!value.to ||
    !!value.q ||
    !!value.actorId;

  return (
    <div className="flex flex-col gap-3 rounded-lg border bg-card p-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-foreground">Filters</h3>
        {hasActiveFilters && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={clear}
            className="h-7 text-xs text-muted-foreground hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" />
            Clear all
          </Button>
        )}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <div className="space-y-1.5 lg:col-span-2">
          <Label htmlFor="audit-q" className="text-xs">
            Search
          </Label>
          <Input
            id="audit-q"
            placeholder="Search payload, actor…"
            value={value.q ?? ''}
            onChange={(e) => update({ q: e.target.value })}
          />
        </div>

        {showActorFilter && (
          <div className="space-y-1.5">
            <Label className="text-xs">Actor kind</Label>
            <Select
              value={value.actorKind ?? ALL}
              onValueChange={(v) =>
                update({ actorKind: v === ALL ? undefined : (v as AuditActorKind) })
              }
            >
              <SelectTrigger>
                <SelectValue placeholder="All" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All</SelectItem>
                {ACTOR_KIND_OPTIONS.map((kind) => (
                  <SelectItem key={kind} value={kind}>
                    {kind}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <div className="space-y-1.5">
          <Label className="text-xs">Action</Label>
          <Select
            value={value.action ?? ALL}
            onValueChange={(v) =>
              update({ action: v === ALL ? undefined : (v as AuditActionType) })
            }
          >
            <SelectTrigger>
              <SelectValue placeholder="All actions" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All actions</SelectItem>
              {ACTION_OPTIONS.map((a) => (
                <SelectItem key={a} value={a}>
                  {a}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs">Target</Label>
          <Select
            value={value.targetType ?? ALL}
            onValueChange={(v) =>
              update({
                targetType: v === ALL ? undefined : (v as AuditTargetType),
              })
            }
          >
            <SelectTrigger>
              <SelectValue placeholder="All targets" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All targets</SelectItem>
              {TARGET_OPTIONS.map((t) => (
                <SelectItem key={t} value={t}>
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="audit-from" className="text-xs">
            From
          </Label>
          <Input
            id="audit-from"
            type="date"
            value={value.from?.slice(0, 10) ?? ''}
            onChange={(e) =>
              update({
                from: e.target.value
                  ? new Date(e.target.value).toISOString()
                  : undefined,
              })
            }
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="audit-to" className="text-xs">
            To
          </Label>
          <Input
            id="audit-to"
            type="date"
            value={value.to?.slice(0, 10) ?? ''}
            onChange={(e) =>
              update({
                to: e.target.value
                  ? new Date(e.target.value).toISOString()
                  : undefined,
              })
            }
          />
        </div>
      </div>
    </div>
  );
}
