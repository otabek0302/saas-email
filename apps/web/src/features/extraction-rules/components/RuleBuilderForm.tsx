'use client';

/**
 * RuleBuilderForm — the "+ New Rule" form.
 *
 * Two-step UX:
 *   1. Fill name + dataTypes + filters → "Save" creates the rule.
 *   2. After save, the same form switches into preview mode so the user
 *      can run "Preview on 50 messages" before navigating away. (Today
 *      the backend preview is also a stub returning matched: 0 — we
 *      show that honestly.)
 *
 * Validation runs through `createRuleSchema` (zod) — submit is disabled
 * until the form parses cleanly.
 */
import * as React from 'react';
import { Loader2, PlayCircle, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/shared/components/toaster';
import {
  createRuleSchema,
  EMPTY_FILTERS,
  type CreateRuleInput,
  type DataType,
  type ExtractionRule,
  type RuleFilters,
  type RulePreviewResult,
} from '../types';
import { useCreateRule, usePreviewRule } from '../hooks/use-rules';
import { RuleDataTypeCheckboxes } from './RuleDataTypeCheckboxes';
import { RuleFiltersFieldset } from './RuleFiltersFieldset';
import { RulePreviewTable } from './RulePreviewTable';

export interface RuleBuilderFormProps {
  /** Called after a successful save with the created rule. */
  onCreated?: (rule: ExtractionRule) => void;
  /** Show a "Cancel" button that calls this when clicked. */
  onCancel?: () => void;
}

interface FormState {
  name: string;
  dataTypes: DataType[];
  filters: RuleFilters;
  bodyConsent: boolean;
}

const INITIAL: FormState = {
  name: '',
  dataTypes: [],
  filters: EMPTY_FILTERS,
  bodyConsent: false,
};

export function RuleBuilderForm({
  onCreated,
  onCancel,
}: RuleBuilderFormProps) {
  const [form, setForm] = React.useState<FormState>(INITIAL);
  const [createdRule, setCreatedRule] = React.useState<ExtractionRule | null>(
    null,
  );
  const [previewResult, setPreviewResult] =
    React.useState<RulePreviewResult | null>(null);

  const create = useCreateRule();
  const preview = usePreviewRule();

  const parsed = React.useMemo(() => {
    return createRuleSchema.safeParse({
      name: form.name,
      dataTypes: form.dataTypes,
      filters: form.filters,
      bodyConsent: form.bodyConsent,
    });
  }, [form]);

  const nameError =
    !parsed.success && form.name.length > 0
      ? parsed.error.issues.find((i) => i.path[0] === 'name')?.message
      : null;
  const dataTypesError =
    !parsed.success && form.dataTypes.length === 0 && form.name.length > 0
      ? 'Pick at least one data type'
      : null;

  const isReadyToSave = parsed.success && !createdRule;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsed.success) return;
    try {
      const rule = await create.mutateAsync(parsed.data as CreateRuleInput);
      setCreatedRule(rule);
      toast.success('Rule created');
      onCreated?.(rule);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to create rule';
      toast.error(message);
    }
  };

  const handlePreview = async () => {
    if (!createdRule) return;
    setPreviewResult(null);
    try {
      const result = await preview.mutateAsync({
        id: createdRule.id,
        sampleSize: 50,
      });
      setPreviewResult(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Preview failed';
      toast.error(message);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Rule basics</CardTitle>
          <CardDescription>
            Name your rule and pick what you want extracted from matching messages.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="rule-name">Name</Label>
            <Input
              id="rule-name"
              value={form.name}
              maxLength={120}
              placeholder="Acme supplier invoices"
              onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
              aria-invalid={Boolean(nameError)}
              aria-describedby={nameError ? 'rule-name-error' : undefined}
              disabled={Boolean(createdRule)}
            />
            {nameError ? (
              <p id="rule-name-error" className="text-xs text-destructive">
                {nameError}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <Label>Data types</Label>
            <RuleDataTypeCheckboxes
              selected={form.dataTypes}
              bodyConsent={form.bodyConsent}
              onChangeSelected={(next) =>
                setForm((prev) => ({ ...prev, dataTypes: next }))
              }
              onChangeBodyConsent={(next) =>
                setForm((prev) => ({ ...prev, bodyConsent: next }))
              }
            />
            {dataTypesError ? (
              <p className="text-xs text-destructive">{dataTypesError}</p>
            ) : null}
          </div>
        </CardContent>
      </Card>

      <RuleFiltersFieldset
        value={form.filters}
        onChange={(next) => setForm((prev) => ({ ...prev, filters: next }))}
      />

      {createdRule ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Preview</CardTitle>
            <CardDescription>
              Dry-run this rule against the last 50 messages in your inbox to
              see what it would extract.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="self-start"
              onClick={handlePreview}
              disabled={preview.isPending}
            >
              {preview.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <PlayCircle className="h-4 w-4" aria-hidden />
              )}
              Preview on 50 messages
            </Button>
            <RulePreviewTable
              result={previewResult}
              isLoading={preview.isPending}
              error={
                preview.error instanceof Error ? preview.error.message : null
              }
            />
          </CardContent>
        </Card>
      ) : null}

      <div className="flex items-center justify-end gap-2">
        {onCancel ? (
          <Button type="button" variant="ghost" onClick={onCancel}>
            {createdRule ? 'Close' : 'Cancel'}
          </Button>
        ) : null}
        {createdRule ? null : (
          <Button type="submit" disabled={!isReadyToSave || create.isPending}>
            {create.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <Save className="h-4 w-4" aria-hidden />
            )}
            Save rule
          </Button>
        )}
      </div>
    </form>
  );
}
