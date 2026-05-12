'use client';

/**
 * Plan-state hooks (TASK-033).
 *
 * Wraps the billing API client in TanStack Query so the billing page can
 * read the current workspace plan, kick off checkout, and open the Stripe
 * customer portal — all from a single import.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  cancelSubscription,
  createCheckoutSession,
  createPortalSession,
  getWorkspacePlan,
} from '../api/client';
import type { CheckoutSessionInput } from '../types';

const PLAN_QUERY_KEY = ['billing', 'plan'] as const;

export function usePlan() {
  return useQuery({
    queryKey: PLAN_QUERY_KEY,
    queryFn: getWorkspacePlan,
    staleTime: 60 * 1000,
  });
}

export function useCheckout() {
  return useMutation({
    mutationFn: async (input: CheckoutSessionInput) => {
      const session = await createCheckoutSession(input);
      // HARD CONTRACT: redirect via window.location to Stripe-hosted checkout.
      if (typeof window !== 'undefined') {
        window.location.href = session.url;
      }
      return session;
    },
  });
}

export function useBillingPortal() {
  return useMutation({
    mutationFn: async () => {
      const session = await createPortalSession();
      if (typeof window !== 'undefined') {
        window.location.href = session.url;
      }
      return session;
    },
  });
}

export function useCancelSubscription() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: cancelSubscription,
    onSuccess: (data) => {
      qc.setQueryData(PLAN_QUERY_KEY, data);
    },
  });
}
