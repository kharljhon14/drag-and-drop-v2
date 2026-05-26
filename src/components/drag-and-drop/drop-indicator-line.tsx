import { cn } from '@/lib/utils';

interface DropIndicatorLineProps {
  className?: string;
  label?: string;
}

export function DropIndicatorLine({
  className,
  label = 'Drop here'
}: DropIndicatorLineProps) {
  return (
    <div className={cn('pointer-events-none relative h-0 z-20', className)}>
      <div className="absolute inset-x-2 top-1/2 flex -translate-y-1/2 items-center gap-2 rounded-xl border border-primary/20 bg-primary/[0.04] px-2.5 py-1.5 shadow-[0_10px_24px_rgba(37,99,235,0.08)]">
        <span className="size-2.5 shrink-0 rounded-full border-2 border-primary bg-background shadow-sm" />
        <span className="h-[2px] min-w-0 flex-1 rounded-full bg-gradient-to-r from-primary via-primary/80 to-primary/20" />
        <span className="shrink-0 rounded-full border border-primary/25 bg-background/95 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-primary shadow-sm">
          {label}
        </span>
      </div>
    </div>
  );
}
