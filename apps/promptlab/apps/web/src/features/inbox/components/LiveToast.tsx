'use client';

/**
 * LiveToast — small dismissible banner that surfaces "n new records
 * arrived" while the user is mid-scroll. Distinct from the row flash
 * animation: this is the global signal, the flash is the local one.
 */
import { useEffect, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface LiveToastProps {
 lastReceivedId: string | null;
 onJumpToTop?: () => void;
}

export function LiveToast({ lastReceivedId, onJumpToTop }: LiveToastProps) {
 const [dismissedFor, setDismissedFor] = useState<string | null>(null);
 const visible = lastReceivedId !== null && dismissedFor !== lastReceivedId;

 useEffect(() => {
 if (!visible) return;
 const t = setTimeout(() => setDismissedFor(lastReceivedId), 8_000);
 return () => clearTimeout(t);
 }, [visible, lastReceivedId]);

 if (!visible) return null;

 return (
 <div
 role="status"
 aria-live="polite"
 className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-full border border-primary/30 bg-card px-4 py-2"
 >
 <Sparkles className="h-4 w-4 text-primary" aria-hidden />
 <span className="text-sm text-foreground">New record arrived</span>
 {onJumpToTop && (
 <Button variant="link" size="sm" onClick={onJumpToTop} className="h-auto p-0">
 Jump to top
 </Button>
 )}
 <button
 type="button"
 onClick={() => setDismissedFor(lastReceivedId)}
 aria-label="Dismiss"
 className="rounded-full p-1 text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
 >
 <X className="h-3.5 w-3.5" aria-hidden />
 </button>
 </div>
 );
}
