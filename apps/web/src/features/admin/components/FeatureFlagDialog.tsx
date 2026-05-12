'use client';

import * as React from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@/features/auth/components/zod-resolver';
import { z } from 'zod';
import { Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useUpsertFeatureFlag } from '../hooks/use-feature-flags';
import type { FeatureFlag } from '../api/client';

const SCHEMA = z.object({
  key: z
    .string()
    .min(2)
    .regex(/^[a-z0-9._-]+$/i, 'lowercase letters, digits, dot, dash, underscore'),
  description: z.string().min(8),
  scope: z.enum(['global', 'plan', 'workspace', 'user']),
  scopeValue: z.string().nullable(),
  enabled: z.boolean(),
});

type FormValues = z.infer<typeof SCHEMA>;

interface FeatureFlagDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'create' | 'edit';
  initial: FeatureFlag | null;
}

/**
 * Form for creating or editing a feature flag (RHF + Zod).
 *
 * Scope-value rules:
 *  - global → scopeValue must be null
 *  - plan   → scopeValue ∈ { free, pro, enterprise, custom }
 *  - workspace → scopeValue is a workspace id (ws_…)
 *  - user → scopeValue is a user id (usr_…)
 */
export function FeatureFlagDialog({
  open,
  onOpenChange,
  mode,
  initial,
}: FeatureFlagDialogProps) {
  const mut = useUpsertFeatureFlag();
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(SCHEMA),
    defaultValues: initial
      ? {
          key: initial.key,
          description: initial.description,
          scope: initial.scope,
          scopeValue: initial.scopeValue,
          enabled: initial.enabled,
        }
      : {
          key: '',
          description: '',
          scope: 'global',
          scopeValue: null,
          enabled: false,
        },
  });

  React.useEffect(() => {
    if (!open) reset();
  }, [open, reset]);

  const scope = watch('scope');
  const enabled = watch('enabled');

  const onSubmit = async (values: FormValues) => {
    await mut.mutateAsync({
      ...values,
      scopeValue: values.scope === 'global' ? null : values.scopeValue,
      updatedAt: new Date().toISOString(),
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {mode === 'create' ? 'New feature flag' : 'Edit feature flag'}
          </DialogTitle>
          <DialogDescription>
            Audit-logged change. Takes effect within 60s of save.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="ff-key">Key</Label>
            <Input
              id="ff-key"
              {...register('key')}
              disabled={mode === 'edit'}
              placeholder="beta.bulk_reparse"
            />
            {errors.key && (
              <p className="text-xs text-destructive">{errors.key.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ff-desc">Description</Label>
            <Textarea
              id="ff-desc"
              {...register('description')}
              rows={2}
              placeholder="Enable the bulk reparse button…"
            />
            {errors.description && (
              <p className="text-xs text-destructive">{errors.description.message}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Scope</Label>
              <Select
                value={scope}
                onValueChange={(v: FormValues['scope']) => {
                  setValue('scope', v);
                  if (v === 'global') setValue('scopeValue', null);
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="global">Global</SelectItem>
                  <SelectItem value="plan">Plan</SelectItem>
                  <SelectItem value="workspace">Workspace</SelectItem>
                  <SelectItem value="user">User</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ff-scope-value">Scope value</Label>
              <Input
                id="ff-scope-value"
                {...register('scopeValue')}
                disabled={scope === 'global'}
                placeholder={
                  scope === 'plan'
                    ? 'pro / enterprise / …'
                    : scope === 'workspace'
                      ? 'ws_…'
                      : scope === 'user'
                        ? 'usr_…'
                        : 'n/a (global)'
                }
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-md border p-3">
            <div>
              <Label className="text-sm font-medium">Enabled</Label>
              <p className="text-xs text-muted-foreground">
                When off, flag returns false for all checks.
              </p>
            </div>
            <Switch
              checked={enabled}
              onCheckedChange={(c) => setValue('enabled', c)}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting || mut.isPending}>
              {(isSubmitting || mut.isPending) && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              {mode === 'create' ? 'Create flag' : 'Save changes'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
