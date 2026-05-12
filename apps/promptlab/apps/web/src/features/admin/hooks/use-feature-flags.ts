'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminClient, type FeatureFlag } from '../api/client';

export const useFeatureFlags = () =>
  useQuery({
    queryKey: ['admin', 'feature-flags'],
    queryFn: () => adminClient.listFeatureFlags(),
    staleTime: 60_000,
  });

export const useUpsertFeatureFlag = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: FeatureFlag) => adminClient.upsertFeatureFlag(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'feature-flags'] }),
  });
};

export const useDeleteFeatureFlag = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (key: string) => adminClient.deleteFeatureFlag(key),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'feature-flags'] }),
  });
};
