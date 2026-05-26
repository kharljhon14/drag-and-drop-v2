import { useDroppable } from '@dnd-kit/core';
import { Trash2 } from 'lucide-react';

import { useActiveDragElement } from '@/hooks/drag-and-drop/use-active-drag-element';
import { cn } from '@/lib/utils';

interface Props {
  containerClassName?: string;
}

export function DeleteDropZone({ containerClassName }: Props) {
  const { activeElement } = useActiveDragElement();
  const { isOver, setNodeRef } = useDroppable({
    id: 'delete-zone',
    data: { type: 'delete-zone' }
  });

  if (!activeElement) return null;

  const baseClassName = containerClassName ?? 'absolute inset-x-4 bottom-3 z-20';

  return (
    <div className={cn(baseClassName, 'pointer-events-none')}>
      <div
        ref={setNodeRef}
        className="pointer-events-auto w-full"
      >
        <div
          className={cn(
            'flex w-full items-center justify-center gap-3 rounded-2xl border px-6 py-3 text-sm font-semibold shadow-sm transition-all backdrop-blur-sm sm:text-base',
            isOver
              ? 'border-red-400 bg-red-50 text-red-700 shadow-[0_14px_30px_rgba(248,113,113,0.35)]'
              : 'border-red-200/70 bg-background/90 text-red-500'
          )}
        >
          <Trash2 className="size-5" />
          Drop here to delete
        </div>
      </div>
    </div>
  );
}
