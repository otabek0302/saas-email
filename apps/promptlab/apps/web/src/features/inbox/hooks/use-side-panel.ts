'use client';

/**
 * useSidePanel — manages the selected record for the right-side
 * detail Sheet (TASK-094). Keeps state in URL so the panel is
 * deep-linkable and survives reloads.
 */
import { useCallback } from 'react';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';

const PARAM = 'selected';

interface UseSidePanelResult {
  selectedId: string | null;
  open: (id: string) => void;
  close: () => void;
  isOpen: boolean;
}

export function useSidePanel(): UseSidePanelResult {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const selectedId = searchParams.get(PARAM);

  const open = useCallback(
    (id: string) => {
      const next = new URLSearchParams(searchParams.toString());
      next.set(PARAM, id);
      router.replace(`${pathname}?${next.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  const close = useCallback(() => {
    const next = new URLSearchParams(searchParams.toString());
    next.delete(PARAM);
    const qs = next.toString();
    router.replace(`${pathname}${qs ? `?${qs}` : ''}`, { scroll: false });
  }, [pathname, router, searchParams]);

  return {
    selectedId,
    open,
    close,
    isOpen: !!selectedId,
  };
}
