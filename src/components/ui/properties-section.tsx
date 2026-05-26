import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

interface Props {
  title: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function PropertiesSection({ title, children, action, className }: Props) {
  // Temporary product request: hide Advanced styles controls in the editor.
  if (title.trim().toLowerCase() === 'advanced styles') {
    return null;
  }

  return (
    <section
      className={cn(
        'rounded-2xl border border-border/60 bg-background/80 shadow-[0_10px_22px_rgba(15,23,42,0.08)]',
        className
      )}
    >
      <div className="flex items-center justify-between border-b border-border/60 px-3 py-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-muted-foreground">
          {title}
        </p>
        {action}
      </div>
      <div className="p-3">{children}</div>
    </section>
  );
}
