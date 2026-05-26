import { type UniqueIdentifier, useDroppable } from '@dnd-kit/core';
import React, { type PropsWithChildren } from 'react';

import { useActiveDragElement } from '@/hooks/drag-and-drop/use-active-drag-element';
import { useDropIndicator } from '@/hooks/drag-and-drop/use-drop-indicator';
import { DropIndicatorLine } from './drop-indicator-line';

interface Props extends PropsWithChildren {
  id: UniqueIdentifier;
  showHint?: boolean;
  className?: string;
}

export function DroppableElement({ id, children, showHint = true, className }: Props) {
  const { isOver, setNodeRef } = useDroppable({
    id,
    data: { type: 'container', containerId: id }
  });
  const { activeElement } = useActiveDragElement();
  const { indicator } = useDropIndicator();
  const isDragging = Boolean(activeElement);
  const isActiveContainer = indicator?.containerId === String(id);
  const isEmpty = React.Children.count(children) === 0;

  const frameClass = isOver || isActiveContainer
    ? 'outline outline-2 outline-primary/45 bg-primary/[0.03] shadow-[inset_0_0_0_1px_rgba(37,99,235,0.08)]'
    : 'outline outline-1 outline-transparent';

  return (
    <div
      ref={setNodeRef}
      data-drop-container-id={String(id)}
      className={`relative h-full w-full overflow-y-auto rounded-xl transition-all ${isDragging ? 'cursor-copy' : ''} ${frameClass} ${className ?? ''}`}
    >
      {isDragging && (isOver || isEmpty || isActiveContainer) && (
        <div className="pointer-events-none absolute inset-1.5 rounded-xl border-2 border-dashed border-primary/35 bg-primary/[0.05] shadow-[inset_0_0_0_1px_rgba(37,99,235,0.08)]" />
      )}
      {showHint && (isOver || (isDragging && isEmpty) || isActiveContainer) && (
        <DropIndicatorLine />
      )}
      {children}
    </div>
  );
}
