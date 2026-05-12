'use client';

import { useQuery, useMutation } from '@tanstack/react-query';
import {
  auditClient,
  type AuditFilters,
  type AuditScope,
} from '../api/client';

/**
 * Query hooks for audit log scopes.
 *
 * - useAuditList: paginated list with filter object as part of the key
 * - useAuditEntry: single entry with full payload
 * - useExportSelfAudit: triggers CSV export job (visible only on /audit)
 */

const KEY_BASE = ['audit'] as const;

export const auditKeys = {
  list: (scope: AuditScope, filters: AuditFilters) =>
    [...KEY_BASE, 'list', scope, filters] as const,
  detail: (id: string) => [...KEY_BASE, 'detail', id] as const,
};

export const useAuditList = (scope: AuditScope, filters: AuditFilters) =>
  useQuery({
    queryKey: auditKeys.list(scope, filters),
    queryFn: () => auditClient.list(scope, filters),
    staleTime: 30_000,
  });

export const useAuditEntry = (id: string | null) =>
  useQuery({
    queryKey: auditKeys.detail(id ?? '__none'),
    queryFn: () => (id ? auditClient.get(id) : Promise.resolve(null)),
    enabled: Boolean(id),
  });

export const useExportSelfAudit = () =>
  useMutation({
    mutationFn: (filters: AuditFilters) => auditClient.exportSelf(filters),
  });
