import { useDraggable } from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import type { PropsWithChildren } from 'react';

import type { DataElement } from '@/const';
import { useCanvasElements } from '@/hooks/drag-and-drop/use-canvas-elements';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { createCanvasItem } from '@/lib/drag-and-drop';
import { cn } from '@/lib/utils';

interface Props extends PropsWithChildren {
  layout: DataElement;
}

export default function DraggableLayout({ layout }: Props) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `source-${layout.id}`
  });
  const setCanvasElements = useCanvasElements((state) => state.setCanvasElements);
  const isMobile = useIsMobile();

  const style = {
    transform: isDragging ? undefined : CSS.Translate.toString(transform)
  };

  const preview = layout.preview || layout.obj?.htmlString || '';
  const isColumns = layout.type === 'columns';

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      style={style}
      onClick={() => {
        if (!isMobile) return;
        setCanvasElements((items) => {
          const rowLayouts = layout.type === 'columns' ? layout.layoutRowLayouts : undefined;
          const rowCount =
            layout.type === 'columns'
              ? rowLayouts?.length ?? Math.max(1, Math.floor(layout.layoutRows ?? 1))
              : 1;
          const newItems =
            rowCount > 1
              ? Array.from({ length: rowCount }, (_value, rowIndex) => {
                  const rowBase = rowLayouts
                    ? { ...layout, layoutRowIndex: rowIndex }
                    : layout;
                  return createCanvasItem(rowBase);
                })
              : [
                  createCanvasItem(
                    rowLayouts ? { ...layout, layoutRowIndex: 0 } : layout
                  )
                ];
          return [...items, ...newItems];
        });
      }}
      className="w-full min-w-0 cursor-grab active:cursor-grabbing transition-transform duration-200 ease-out hover:-translate-y-0.5 touch-none"
    >
      <div
        className={cn(
          'border border-border/70 h-[120px] rounded-2xl py-8 px-3 my-2 shadow-sm bg-background/90',
          layout.classes,
          layout.type !== 'design' && 'bg-muted/40',
          isColumns && 'columns-preview'
        )}
        dangerouslySetInnerHTML={{ __html: preview }}
      ></div>
      <h3 className="text-xs font-medium text-center text-muted-foreground truncate">{layout.name}</h3>
    </div>
  );
}
