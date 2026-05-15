'use client';

/**
 * Post-signup onboarding state hook.
 *
 * Wraps `GET /api/onboarding/state`. Used immediately after a successful
 * signup to decide whether to route the user into the "name your first
 * workspace" page or straight to `/dashboard`.
 *
 * Cache key: `['onboarding', 'state']`. Workspace create/delete mutations
 * invalidate this key so a returning user who just created a workspace
 * doesn't get bounced into onboarding again.
 */

import { useQuery } from '@tanstack/react-query';
import {
  getOnboardingState,
  type OnboardingState,
} from '@/features/workspace/api/onboarding';

export interface UseOnboardingStateOptions {
  /**
   * Disable the query (e.g. while the session is still loading or the
   * user is unauthenticated) — prevents a 401 storm before tokens are
   * available.
   */
  enabled?: boolean;
}

export function useOnboardingState(options: UseOnboardingStateOptions = {}) {
  return useQuery<OnboardingState, Error>({
    queryKey: ['onboarding', 'state'],
    queryFn: ({ signal }) => getOnboardingState(signal),
    enabled: options.enabled ?? true,
    // Refetched explicitly on signup; otherwise the state can sit stale
    // for the rest of the session — first-signin is a one-shot event.
    staleTime: 5 * 60_000,
    retry: 1,
  });
}
