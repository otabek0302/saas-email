import * as React from 'react';

/**
 * Standard heading block reused across admin pages. Keeps title size
 * and spacing consistent — pattern lifted (not copied) from the
 * sitora-tours admin layout.
 */
export interface AdminPageHeaderProps {
  title: string;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
}

export function AdminPageHeader({
  title,
  subtitle,
  actions,
}: AdminPageHeaderProps): React.JSX.Element {
  return (
    <header className="mb-6 flex items-start justify-between gap-4 border-b border-border/60 pb-4">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-lg font-semibold tracking-tight text-foreground">{title}</h1>
        {subtitle ? (
          <div className="text-sm text-muted-foreground">{subtitle}</div>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </header>
  );
}
