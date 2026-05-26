import { useDraggable } from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { memo } from 'react';

import type { DataElement } from '@/const';
import { useCanvasElements } from '@/hooks/drag-and-drop/use-canvas-elements';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { createCanvasItem } from '@/lib/drag-and-drop';
import { cn } from '@/lib/utils';

interface Props {
  element: DataElement;
  className?: string;
}

const DraggableElement = memo(function DraggableElement({ element, className }: Props) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `source-${element.id}`
  });
  const setCanvasElements = useCanvasElements((state) => state.setCanvasElements);
  const isMobile = useIsMobile();
  const previewImage = element.obj.previewImage;
  const isBlock = element.type === 'block';
  const blockPreview = previewImage || '/images/blockPlaceholder.png';

  const style = {
    transform: isDragging ? undefined : CSS.Translate.toString(transform)
  };

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      style={style}
      onClick={() => {
        if (!isMobile) return;
        setCanvasElements((items) => [...items, createCanvasItem(element)]);
      }}
      className={cn(
        'bg-background/90 border border-border/70 shadow-sm cursor-grab active:cursor-grabbing flex-1 p-3 rounded-xl flex w-full flex-col gap-2 transition-all duration-200 ease-out hover:-translate-y-0.5 hover:shadow-md touch-none',
        isBlock ? 'items-stretch' : 'items-center',
        className
      )}
    >
      {isBlock ? (
        <div className="w-full h-24 rounded-lg border border-border/70 bg-muted/30 overflow-hidden flex items-center justify-center">
          <img
            src={blockPreview}
            alt={`${element.name} preview`}
            className="h-full w-full object-contain"
            loading="lazy"
          />
        </div>
      ) : (
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-muted/40 text-muted-foreground">
          {element.icon}
        </div>
      )}
      <p
        className={cn(
          'text-xs font-medium text-muted-foreground',
          isBlock ? 'text-left leading-snug' : 'text-center'
        )}
      >
        {element.name}
      </p>
    </div>
  );
});

export default DraggableElement;
