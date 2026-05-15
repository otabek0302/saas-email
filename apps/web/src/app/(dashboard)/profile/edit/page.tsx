'use client';

/**
 * Edit profile — reuses the existing ProfileForm (firstName/lastName/timezone/
 * locale/marketingOptIn). On successful save we redirect to /profile/view.
 *
 * The form's own success state flashes for ~3s; we listen to the underlying
 * mutation via a `success-watcher` effect on the `Saved.` status to keep this
 * page agnostic of the form's internal API.
 */

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { ProfileForm } from '@/features/auth/components/ProfileForm';
import { useSession } from '@/features/auth/hooks/use-session';

export default function ProfileEditPage() {
  const session = useSession();
  const router = useRouter();
  const qc = useQueryClient();
  const containerRef = React.useRef<HTMLDivElement>(null);
  const redirectedRef = React.useRef(false);

  // The reused ProfileForm renders `<p role="status">Saved.</p>` on success.
  // Watch for it and redirect to /profile/view. This keeps us decoupled from
  // the form's internal mutation lifecycle.
  React.useEffect(() => {
    const node = containerRef.current;
    if (!node) return;

    const observer = new MutationObserver(() => {
      if (redirectedRef.current) return;
      const status = node.querySelector('[role="status"]');
      if (status && status.textContent?.trim() === 'Saved.') {
        redirectedRef.current = true;
        void qc.invalidateQueries({ queryKey: ['auth', 'me'] });
        router.push('/profile/view');
      }
    });

    observer.observe(node, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [router, qc]);

  if (!session.user) return null;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold text-foreground">Edit profile</h2>
        <p className="text-sm text-muted-foreground">
          Update your name, language, timezone, and marketing preferences.
        </p>
      </div>
      <div ref={containerRef}>
        <ProfileForm user={session.user} />
      </div>
    </div>
  );
}
