'use client';

import { useQuery } from '@tanstack/react-query';
import { adminClient } from '../api/client';

/**
 * MRR + sync health + LLM cost dashboard summary.
 *
 * Refreshes every 60s while the dashboard is mounted to keep alerts fresh
 * without spamming the analytics backend.
 */
export const useMrrSummary = () =>
  useQuery({
    queryKey: ['admin', 'mrr-summary'],
    queryFn: () => adminClient.mrrSummary(),
    staleTime: 30_000,
    refetchInterval: 60_000,
  });

export const useAdminAnalytics = () =>
  useQuery({
    queryKey: ['admin', 'analytics'],
    queryFn: () => adminClient.analytics(),
    staleTime: 5 * 60_000,
  });

export const useConnectorHealth = () =>
  useQuery({
    queryKey: ['admin', 'connector-health'],
    queryFn: () => adminClient.connectorHealth(),
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
