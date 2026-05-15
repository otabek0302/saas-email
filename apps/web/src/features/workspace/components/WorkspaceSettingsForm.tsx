'use client';

/**
 * Workspace settings form.
 *
 * Two editable fields (per the simplified single-workspace contract):
 *   1. Name (required, 2-120 chars)
 *   2. Auto-confirm threshold (percent slider, 0-100% → 0..1 on the wire)
 *
 * Submits via `useUpdateWorkspaceSettings`, which hits
 * `PATCH /api/workspaces/:id`. No mock fallback — errors surface as
 * inline form errors and a toast (the latter raised by the parent page).
 */

import * as React from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FormField } from '@/features/auth/components/FormField';
import { zodResolver } from '@/features/auth/components/zod-resolver';
import {
  workspaceSettingsSchema,
  type WorkspaceSettings,
  type WorkspaceSettingsInput,
} from '@/features/workspace/api/client';
import { useUpdateWorkspaceSettings } from '@/features/workspace/hooks/use-workspace';

interface Props {
  readonly workspace: WorkspaceSettings;
  readonly workspaceId: string;
  readonly canEdit: boolean;
}

export function WorkspaceSettingsForm({ workspace, workspaceId, canEdit }: Props) {
  const update = useUpdateWorkspaceSettings(workspaceId);
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<WorkspaceSettingsInput>({
    resolver: zodResolver(workspaceSettingsSchema),
    defaultValues: {
      name: workspace.name,
      confidenceThreshold: workspace.confidenceThreshold,
    },
    mode: 'onBlur',
  });

  // Reset form when fresh data lands (e.g. after refetch).
  React.useEffect(() => {
    reset({
      name: workspace.name,
      confidenceThreshold: workspace.confidenceThreshold,
    });
  }, [workspace.id, workspace.name, workspace.confidenceThreshold, reset]);

  const threshold = watch('confidenceThreshold');
  const thresholdPct = Math.round((threshold ?? 0) * 100);

  async function onSubmit(values: WorkspaceSettingsInput) {
    setSubmitError(null);
    try {
      const next = await update.mutateAsync(values);
      reset({
        name: next.name,
        confidenceThreshold: next.confidenceThreshold,
      });
      toast.success('Workspace saved');
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Could not save workspace';
      setSubmitError(msg);
      toast.error(msg);
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-6">
      <fieldset disabled={!canEdit} className="contents">
        <section className="flex flex-col gap-4">
          <h2 className="text-base font-semibold text-foreground">General</h2>
          <FormField
            id="ws-name"
            label="Workspace name"
            required
            placeholder="My Workspace"
            {...register('name')}
            error={errors.name?.message}
          />
        </section>

        <section className="flex flex-col gap-4">
          <h2 className="text-base font-semibold text-foreground">AI extraction</h2>
          <div className="flex flex-col gap-2">
            <Label htmlFor="ws-threshold">
              Auto-confirm threshold ·{' '}
              <span className="font-mono text-foreground">{thresholdPct}%</span>
            </Label>
            <Input
              id="ws-threshold"
              type="range"
              min={0}
              max={100}
              step={1}
              value={thresholdPct}
              onChange={(e) =>
                setValue('confidenceThreshold', Number(e.target.value) / 100, {
                  shouldDirty: true,
                  shouldValidate: true,
                })
              }
              aria-describedby="ws-threshold-hint"
              className="h-2 cursor-pointer p-0"
            />
            <p id="ws-threshold-hint" className="text-xs text-muted-foreground">
              Records whose AI confidence falls below this threshold are flagged{' '}
              <strong>needs-review</strong>. Higher values mean stricter review.
            </p>
            {errors.confidenceThreshold ? (
              <p role="alert" className="text-xs text-destructive">
                {errors.confidenceThreshold.message}
              </p>
            ) : null}
          </div>
        </section>
      </fieldset>

      {submitError ? (
        <p role="alert" className="text-sm text-destructive">
          {submitError}
        </p>
      ) : null}

      {canEdit ? (
        <div className="flex justify-end">
          <Button type="submit" disabled={!isDirty || isSubmitting || update.isPending}>
            {isSubmitting || update.isPending ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Only Owners and Admins can edit workspace settings.
        </p>
      )}
    </form>
  );
}
