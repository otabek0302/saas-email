'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminClient, type AdminUser } from '../api/client';

export interface UserListParams {
  q?: string | undefined;
  role?: AdminUser['role'] | undefined;
  status?: AdminUser['status'] | undefined;
  page?: number | undefined;
  pageSize?: number | undefined;
}

export const useAdminUsers = (params: UserListParams) =>
  useQuery({
    queryKey: ['admin', 'users', params],
    queryFn: () => adminClient.listUsers(params),
    staleTime: 30_000,
  });

export const useAdminUserDetail = (id: string | null) =>
  useQuery({
    queryKey: ['admin', 'user', id ?? '__none'],
    queryFn: () => (id ? adminClient.getUser(id) : Promise.resolve(null)),
    enabled: Boolean(id),
  });

export const useAdminUserSuspend = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; reason: string }) =>
      adminClient.suspendUser(input.id, input.reason),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ['admin', 'user', vars.id] });
      qc.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
  });
};

export const useAdminUserUnsuspend = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => adminClient.unsuspendUser(id),
    onSuccess: (_, id) => {
      qc.invalidateQueries({ queryKey: ['admin', 'user', id] });
      qc.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
  });
};

export const useAdminUserResetPassword = () =>
  useMutation({
    mutationFn: (id: string) => adminClient.resetUserPassword(id),
  });

// ---------- Workspaces ----------

export const useAdminWorkspaces = (params: {
  q?: string | undefined;
  plan?: string | undefined;
  status?: string | undefined;
  page?: number | undefined;
  pageSize?: number | undefined;
}) =>
  useQuery({
    queryKey: ['admin', 'workspaces', params],
    queryFn: () => adminClient.listWorkspaces(params),
    staleTime: 30_000,
  });

export const useAdminWorkspaceDetail = (id: string | null) =>
  useQuery({
    queryKey: ['admin', 'workspace', id ?? '__none'],
    queryFn: () => (id ? adminClient.getWorkspace(id) : Promise.resolve(null)),
    enabled: Boolean(id),
  });

// ---------- Billing ----------

export const useAdminBilling = (params: {
  status?: string | undefined;
  workspaceId?: string | undefined;
  page?: number | undefined;
}) =>
  useQuery({
    queryKey: ['admin', 'billing', params],
    queryFn: () => adminClient.listBilling(params),
  });

export const useProposeRefund = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { invoiceId: string; amountEur: number; reason: string }) =>
      adminClient.proposeRefund(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'billing'] }),
  });
};

export const useApproveRefund = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (invoiceId: string) => adminClient.approveRefund(invoiceId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'billing'] }),
  });
};
