'use client';

import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';
import type { Plan } from '@promptlab/types';
import {
  adminClient,
  type AdminAuditEntry,
  type AdminFeatureFlag,
  type AdminKpiSnapshot,
  type AdminPage,
  type AdminPlatformOverview,
  type AdminUserDetail,
  type AdminUserSummary,
  type AdminWorkspaceSummary,
} from '../api/client';

/**
 * TanStack Query hooks for the S13 admin surface.
 *
 * Mutations invalidate the matching list queries so the UI refreshes
 * after a suspend/unsuspend or flag toggle without page-level reloads.
 */

const QK = {
  kpis: ['admin', 'kpis'] as const,
  users: (params: {
    page?: number;
    limit?: number;
    search?: string;
  }) => ['admin', 'users', params] as const,
  user: (id: string) => ['admin', 'users', id] as const,
  workspaces: (params: {
    page?: number;
    limit?: number;
    search?: string;
  }) => ['admin', 'workspaces', params] as const,
  audit: (params: {
    page?: number;
    limit?: number;
    action?: string;
    actorId?: string;
  }) => ['admin', 'audit', params] as const,
  featureFlags: ['admin', 'feature-flags'] as const,
  platform: ['admin', 'super', 'platform'] as const,
};

export function useAdminKpis(): UseQueryResult<AdminKpiSnapshot, Error> {
  return useQuery<AdminKpiSnapshot, Error>({
    queryKey: QK.kpis,
    queryFn: () => adminClient.getKpis(),
    staleTime: 30_000,
  });
}

export function useAdminUsers(params: {
  page?: number;
  limit?: number;
  search?: string;
}): UseQueryResult<AdminPage<AdminUserSummary>, Error> {
  return useQuery<AdminPage<AdminUserSummary>, Error>({
    queryKey: QK.users(params),
    queryFn: () => adminClient.listUsers(params),
    placeholderData: (previous) => previous,
  });
}

export function useAdminUser(
  id: string | undefined,
): UseQueryResult<AdminUserDetail, Error> {
  return useQuery<AdminUserDetail, Error>({
    queryKey: QK.user(id ?? '__none__'),
    queryFn: () => adminClient.getUser(id as string),
    enabled: Boolean(id),
  });
}

export function useSuspendUser(): UseMutationResult<
  { id: string; status: string },
  Error,
  string
> {
  const qc = useQueryClient();
  return useMutation<{ id: string; status: string }, Error, string>({
    mutationFn: (id) => adminClient.suspendUser(id),
    onSuccess: (_data, id) => {
      void qc.invalidateQueries({ queryKey: ['admin', 'users'] });
      void qc.invalidateQueries({ queryKey: QK.user(id) });
      void qc.invalidateQueries({ queryKey: QK.kpis });
    },
  });
}

export function useUnsuspendUser(): UseMutationResult<
  { id: string; status: string },
  Error,
  string
> {
  const qc = useQueryClient();
  return useMutation<{ id: string; status: string }, Error, string>({
    mutationFn: (id) => adminClient.unsuspendUser(id),
    onSuccess: (_data, id) => {
      void qc.invalidateQueries({ queryKey: ['admin', 'users'] });
      void qc.invalidateQueries({ queryKey: QK.user(id) });
      void qc.invalidateQueries({ queryKey: QK.kpis });
    },
  });
}

export function useUpdateUserPlan(): UseMutationResult<
  { id: string; workspaceId: string; plan: Plan },
  Error,
  { id: string; plan: Plan }
> {
  const qc = useQueryClient();
  return useMutation<
    { id: string; workspaceId: string; plan: Plan },
    Error,
    { id: string; plan: Plan }
  >({
    mutationFn: ({ id, plan }) => adminClient.updateUserPlan(id, plan),
    onSuccess: (_data, vars) => {
      void qc.invalidateQueries({ queryKey: ['admin', 'users'] });
      void qc.invalidateQueries({ queryKey: QK.user(vars.id) });
      void qc.invalidateQueries({ queryKey: ['admin', 'workspaces'] });
    },
  });
}

export function useDeleteUser(): UseMutationResult<
  { id: string; status: 'deleted' },
  Error,
  string
> {
  const qc = useQueryClient();
  return useMutation<{ id: string; status: 'deleted' }, Error, string>({
    mutationFn: (id) => adminClient.deleteUser(id),
    onSuccess: (_data, id) => {
      void qc.invalidateQueries({ queryKey: ['admin', 'users'] });
      void qc.invalidateQueries({ queryKey: QK.user(id) });
      void qc.invalidateQueries({ queryKey: QK.kpis });
      void qc.invalidateQueries({ queryKey: ['admin', 'workspaces'] });
    },
  });
}

export function useAdminWorkspaces(params: {
  page?: number;
  limit?: number;
  search?: string;
}): UseQueryResult<AdminPage<AdminWorkspaceSummary>, Error> {
  return useQuery<AdminPage<AdminWorkspaceSummary>, Error>({
    queryKey: QK.workspaces(params),
    queryFn: () => adminClient.listWorkspaces(params),
    placeholderData: (previous) => previous,
  });
}

export function useAdminAudit(params: {
  page?: number;
  limit?: number;
  action?: string;
  actorId?: string;
}): UseQueryResult<AdminPage<AdminAuditEntry>, Error> {
  return useQuery<AdminPage<AdminAuditEntry>, Error>({
    queryKey: QK.audit(params),
    queryFn: () => adminClient.listAudit(params),
    placeholderData: (previous) => previous,
  });
}

export function useAdminFeatureFlags(): UseQueryResult<AdminFeatureFlag[], Error> {
  return useQuery<AdminFeatureFlag[], Error>({
    queryKey: QK.featureFlags,
    queryFn: () => adminClient.listFeatureFlags(),
  });
}

export function useToggleFeatureFlag(): UseMutationResult<
  { key: string; defaultEnabled: boolean },
  Error,
  string
> {
  const qc = useQueryClient();
  return useMutation<{ key: string; defaultEnabled: boolean }, Error, string>({
    mutationFn: (key) => adminClient.toggleFeatureFlag(key),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: QK.featureFlags });
    },
  });
}

export function useAdminPlatformOverview(): UseQueryResult<
  AdminPlatformOverview,
  Error
> {
  return useQuery<AdminPlatformOverview, Error>({
    queryKey: QK.platform,
    queryFn: () => adminClient.getPlatformOverview(),
  });
}
