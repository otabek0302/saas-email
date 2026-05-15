'use client';

/**
 * TanStack hooks for /extractions/rules.
 *
 * Mutations invalidate the rules list cache; preview is a one-shot
 * mutation (not a query) because the user explicitly triggers it from
 * the RuleBuilder form.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  archiveRule,
  createRule,
  getRule,
  listRules,
  listRunsForRule,
  previewRule,
  runRule,
  updateRule,
} from '../api/client';
import type {
  CreateRuleInput,
  ExtractionRule,
  RulePreviewResult,
  RuleRunResult,
  UpdateRuleInput,
} from '../types';

export const RULES_KEY = ['extraction-rules'] as const;
export const RULE_KEY = (id: string) => ['extraction-rules', id] as const;
export const RULE_RUNS_KEY = (id: string) =>
  ['extraction-rules', id, 'runs'] as const;

export function useRules() {
  return useQuery<ExtractionRule[]>({
    queryKey: RULES_KEY,
    queryFn: listRules,
    staleTime: 30_000,
  });
}

export function useRule(id: string | null) {
  return useQuery<ExtractionRule>({
    queryKey: id ? RULE_KEY(id) : ['extraction-rules', 'none'],
    queryFn: () => getRule(id as string),
    enabled: Boolean(id),
  });
}

export function useRuleRuns(id: string | null) {
  return useQuery({
    queryKey: id ? RULE_RUNS_KEY(id) : ['extraction-rules', 'none', 'runs'],
    queryFn: () => listRunsForRule(id as string),
    enabled: Boolean(id),
    // Poll while any run is active so the list-row status badge stays fresh.
    refetchInterval: (query) => {
      const data = query.state.data;
      if (!data) return false;
      const active = data.some(
        (r) => r.status === 'queued' || r.status === 'running',
      );
      return active ? 5000 : false;
    },
  });
}

export function useCreateRule() {
  const qc = useQueryClient();
  return useMutation<ExtractionRule, Error, CreateRuleInput>({
    mutationFn: createRule,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: RULES_KEY });
    },
  });
}

export function useUpdateRule(id: string) {
  const qc = useQueryClient();
  return useMutation<ExtractionRule, Error, UpdateRuleInput>({
    mutationFn: (patch) => updateRule(id, patch),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: RULES_KEY });
      qc.invalidateQueries({ queryKey: RULE_KEY(id) });
    },
  });
}

export function useArchiveRule() {
  const qc = useQueryClient();
  return useMutation<ExtractionRule, Error, string>({
    mutationFn: archiveRule,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: RULES_KEY });
    },
  });
}

export function usePreviewRule() {
  return useMutation<
    RulePreviewResult,
    Error,
    { id: string; sampleSize?: number }
  >({
    mutationFn: ({ id, sampleSize = 50 }) => previewRule(id, sampleSize),
  });
}

export function useRunRule() {
  const qc = useQueryClient();
  return useMutation<RuleRunResult, Error, { id: string }>({
    mutationFn: ({ id }) => runRule(id),
    onSuccess: (_data, { id }) => {
      qc.invalidateQueries({ queryKey: RULE_RUNS_KEY(id) });
    },
  });
}
