import { useDroppable } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowDown, ArrowUp, Copy, Trash2 } from 'lucide-react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import {
  type CSSProperties,
  Fragment,
  memo,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState
} from 'react';

import type { DataElement } from '@/const';
import { useActiveDragElement } from '@/hooks/drag-and-drop/use-active-drag-element';
import { useCanvasElements } from '@/hooks/drag-and-drop/use-canvas-elements';
import { useColumnSelection } from '@/hooks/drag-and-drop/use-column-selection';
import { useDropIndicator } from '@/hooks/drag-and-drop/use-drop-indicator';
import { useSelectedElement } from '@/hooks/drag-and-drop/use-selected-element';
import { useToggleCanvasScreen } from '@/hooks/use-toggle-canvas-screen';
import {
  extractRootClassNamesFromHtml,
  resolveBootstrapDisplayForCanvas
} from '@/lib/bootstrap-display';
import { buildColumnKey } from '@/lib/columns';
import { buildElementHtml, hasParsley } from '@/lib/content-html';
import { moveCanvasElement, shouldIgnoreDragStart } from '@/lib/drag-and-drop';
import { parseInlineStyle } from '@/lib/inline-style';
import { cn } from '@/lib/utils';
import type { LayoutDefinition } from '@/types/layout';

import ParsleyPreview from '../preview/parsley-preview';
import { Button } from '../ui/button';
import { BlockPopover } from './block-popover';
import { ColumnsPopover } from './columns-popover';
import { DropIndicatorLine } from './drop-indicator-line';
import EmbedInputElement from './embed-input-element';
import MediaInputElement from './media-input-element';
import ParagraphInputElement from './paragraph-input-element';
import TextInputElement from './text-input-element';
import WYSIWYGElement from './wysiwyg-element';

interface ColumnsPreviewProps {
  layout: LayoutDefinition;
  instanceKey?: string;
  columnKeys?: string[];
  elementId?: string;
  rowIndex?: number;
}

type LayoutMode = 'stack' | 'simple' | 'layout';

function useParentLayoutMode() {
  const ref = useRef<HTMLDivElement | null>(null);
  const [mode, setMode] = useState<LayoutMode>('stack');
  const [width, setWidth] = useState(0);

  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return;
    if (!ref.current) return;

    const el = ref.current;

    const update = (w: number) => {
      setWidth(w);
      if (w < 640) setMode('stack');
      else if (w < 1024) setMode('simple');
      else setMode('layout');
    };

    update(el.clientWidth);

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) update(entry.contentRect.width);
    });

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return { containerRef: ref, mode, width };
}

const splitClassTokens = (value?: string) =>
  (value ?? '')
    .split(/[\s,]+/)
    .map((token) => token.trim())
    .filter(Boolean);

const subtractClassTokens = (value?: string, remove?: string) => {
  if (!value) return '';
  const removeSet = new Set(splitClassTokens(remove));
  return splitClassTokens(value)
    .filter((token) => !removeSet.has(token))
    .join(' ');
};

export function ColumnElement({
  layout,
  instanceKey,
  columnKeys,
  elementId,
  rowIndex
}: ColumnsPreviewProps) {
  const cols = useMemo(() => {
    const layouts = layout.rowLayouts ?? [];
    if (layouts.length > 0) {
      const index = typeof rowIndex === 'number' ? rowIndex : 0;
      return layouts[index]?.columns ?? layouts[0]?.columns ?? layout.columns ?? [];
    }
    return layout.columns ?? [];
  }, [layout.columns, layout.rowLayouts, rowIndex]);
  const { containerRef, mode } = useParentLayoutMode();
  const fallbackId = useId();
  const instanceId = useMemo(() => instanceKey ?? fallbackId, [instanceKey, fallbackId]);
  const { canvasElements } = useCanvasElements();
  const elementLookupId = elementId ?? instanceId;
  const parentElement = useMemo(
    () =>
      canvasElements.find((item) => item.id === elementLookupId)
      ?? canvasElements.find((item) => item.instanceKey === elementLookupId),
    [canvasElements, elementLookupId]
  );
  const childrenByColumnId = useMemo(() => {
    const map = new Map<string, DataElement[]>();
    for (const entry of canvasElements) {
      const parentId = String(entry.parentColumnId ?? '').trim();
      if (!parentId) continue;
      const bucket = map.get(parentId);
      if (bucket) {
        bucket.push(entry);
      } else {
        map.set(parentId, [entry]);
      }
    }
    return map;
  }, [canvasElements]);
  const columnSettings = parentElement?.columnSettings ?? [];
  const totalSpan = cols.reduce((sum, col) => sum + Number(col.width || 1), 0) || cols.length || 1;

  let gridCols: number;
  switch (mode) {
    case 'stack':
      gridCols = 1;
      break;
    case 'simple':
      gridCols = Math.min(cols.length || 1, 2);
      break;
    case 'layout':
    default:
      gridCols = totalSpan;
      break;
  }

  const columnMeta = useMemo(
    () =>
      cols.map((col, index) => ({
        id: columnKeys?.[index] ?? buildColumnKey(instanceId, col.width, layout.name, index),
        span: Number(col.width) || 1
      })),
    [cols, columnKeys, instanceId, layout.name]
  );

  const customClasses = parentElement?.obj.className ?? parentElement?.classes ?? '';
  const customId = parentElement?.obj.htmlId ?? '';
  const inlineStyle = useMemo(
    () => parseInlineStyle(parentElement?.obj.inlineStyle ?? ''),
    [parentElement?.obj.inlineStyle]
  );
  const hasRowClass = useMemo(() => /\brow\b/.test(customClasses), [customClasses]);
  const containerStyle = useMemo(() => {
    const nextStyle = { ...inlineStyle };
    if (hasRowClass) {
      if (nextStyle.marginLeft === undefined) nextStyle.marginLeft = 0;
      if (nextStyle.marginRight === undefined) nextStyle.marginRight = 0;
    }
    nextStyle.display = 'grid';
    nextStyle.gridTemplateColumns = `repeat(${gridCols}, minmax(0, 1fr))`;
    return nextStyle;
  }, [gridCols, hasRowClass, inlineStyle]);

  return (
    <div
      ref={containerRef}
      id={customId || undefined}
      className={cn('grid gap-1 w-full h-full', customClasses)}
      style={containerStyle}
    >
      {columnMeta.map((column, index) => {
        const children = childrenByColumnId.get(column.id) ?? [];
        const columnOverrides = columnSettings[index] ?? {};
        const baseColumnClasses = cols[index]?.classes ?? '';

        return (
          <ColumnDropZone
            key={column.id}
            id={column.id}
            span={column.span}
            mode={mode}
            childrenElements={children}
            index={index}
            total={columnMeta.length}
            columnsElementId={elementLookupId}
            columnClasses={columnOverrides.classes}
            columnInlineStyle={columnOverrides.inlineStyle}
            columnHtmlId={columnOverrides.htmlId}
            baseColumnClasses={baseColumnClasses}
          />
        );
      })}
    </div>
  );
}

interface ColumnDropZoneProps {
  id: string;
  span: number;
  mode: LayoutMode;
  childrenElements: DataElement[];
  index: number;
  total: number;
  columnsElementId?: string;
  columnClasses?: string;
  columnInlineStyle?: string;
  columnHtmlId?: string;
  baseColumnClasses?: string;
}

function ColumnDropZone({
  id,
  span,
  mode,
  childrenElements,
  index,
  total,
  columnsElementId,
  columnClasses,
  columnInlineStyle,
  columnHtmlId,
  baseColumnClasses
}: ColumnDropZoneProps) {
  const { setNodeRef: droppableNodeRef, isOver } = useDroppable({
    id,
    data: { type: 'container', containerId: id, ownerId: columnsElementId ?? id }
  });
  const { canvasSize } = useToggleCanvasScreen();
  const { activeElement } = useActiveDragElement();
  const isDragging = Boolean(activeElement);
  const { indicator } = useDropIndicator();
  const dropIndicatorIndex = indicator?.containerId === id ? indicator.index : null;
  const showDropIndicator = isDragging && dropIndicatorIndex !== null;
  const { selectedColumnsElementId, selectedColumnIndex, setSelection } = useColumnSelection();
  const pointerDownRef = useRef<{ x: number; y: number } | null>(null);
  const movedRef = useRef(false);

  const effectiveSpan = mode === 'layout' ? span : 1;
  const isEmpty = childrenElements.length === 0;
  const showContainerHint = isDragging && isEmpty && (isOver || showDropIndicator);
  const isSelected =
    columnsElementId
    && selectedColumnsElementId === columnsElementId
    && selectedColumnIndex === index;
  const parsedColumnStyle = useMemo(
    () => parseInlineStyle(columnInlineStyle ?? ''),
    [columnInlineStyle]
  );
  const previewColumnClasses = useMemo(
    () => subtractClassTokens(columnClasses, baseColumnClasses),
    [baseColumnClasses, columnClasses]
  );
  const columnClassesForVisibility = useMemo(
    () => `${baseColumnClasses ?? ''} ${columnClasses ?? ''}`.trim(),
    [baseColumnClasses, columnClasses]
  );
  const responsiveColumnDisplay = resolveBootstrapDisplayForCanvas(
    columnClassesForVisibility,
    canvasSize
  );
  const resolvedHtmlId = useMemo(() => {
    const trimmed = String(columnHtmlId ?? '').trim();
    return trimmed || undefined;
  }, [columnHtmlId]);
  const dropZoneStyle = useMemo(() => {
    const nextStyle: CSSProperties = { ...parsedColumnStyle };
    if (responsiveColumnDisplay) {
      nextStyle.display = responsiveColumnDisplay;
    }
    nextStyle.gridColumn = `span ${effectiveSpan} / span ${effectiveSpan}`;
    if (!nextStyle.width) nextStyle.width = '100%';
    if (!nextStyle.height) nextStyle.height = '100%';
    return nextStyle;
  }, [effectiveSpan, parsedColumnStyle, responsiveColumnDisplay]);

  // Use a tiny click threshold so column selection does not fight drag/drop.
  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    if (shouldIgnoreDragStart(event.target)) return;
    const target = event.target as HTMLElement;
    if (target.closest('[data-dnd-id]')) return;
    pointerDownRef.current = { x: event.clientX, y: event.clientY };
    movedRef.current = false;
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointerDownRef.current) return;
    const dx = event.clientX - pointerDownRef.current.x;
    const dy = event.clientY - pointerDownRef.current.y;
    if (Math.hypot(dx, dy) > 6) movedRef.current = true;
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointerDownRef.current) return;
    const moved = movedRef.current;
    pointerDownRef.current = null;
    if (moved || isDragging) return;
    if (!columnsElementId) return;
    if (shouldIgnoreDragStart(event.target)) return;
    const target = event.target as HTMLElement;
    if (target.closest('[data-dnd-id]')) return;
    setSelection(columnsElementId, index);
  };

  return (
    <div
      ref={droppableNodeRef}
      id={resolvedHtmlId}
      data-drop-container-id={id}
      data-drop-owner={columnsElementId ?? id}
      style={dropZoneStyle}
      className={cn(
        'relative rounded-lg transition-colors outline outline-1 outline-border/70 bg-background/40',
        isOver ? 'outline-sky-300 bg-sky-50/40' : 'hover:outline-border',
        isSelected ? 'outline-sky-400 ring-2 ring-sky-200/70' : '',
        isEmpty || isDragging ? 'min-h-24' : '',
        previewColumnClasses
      )}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
    >
      {isDragging && (isOver || isEmpty || showDropIndicator) && (
        <div className="pointer-events-none absolute inset-2 rounded-md border-2 border-dashed border-primary/40 bg-primary/5 shadow-[inset_0_0_0_1px_rgba(59,130,246,0.12)]" />
      )}
      {total > 1 && (
        <div className="pointer-events-none absolute left-2 top-2 rounded-full bg-background/80 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground shadow-sm">
          Col {index + 1}
        </div>
      )}
      {showContainerHint && (
        <DropIndicatorLine className="absolute inset-x-0 top-1/2" />
      )}
      <SortableContext
        strategy={verticalListSortingStrategy}
        items={childrenElements.map((i) => i.id)}
      >
        <div className={cn('flex flex-col', isDragging && 'pb-8 gap-6')}>
          {showDropIndicator &&
            dropIndicatorIndex === 0 &&
            childrenElements.length === 0 && <DropIndicatorLine />}
          {childrenElements.map((child, index) => (
            <Fragment key={child.id}>
              {showDropIndicator && dropIndicatorIndex === index && (
                <DropIndicatorLine />
              )}
              <SortableChildMemo
                child={child}
                index={index}
                siblingCount={childrenElements.length}
              />
            </Fragment>
          ))}
          {showDropIndicator &&
            dropIndicatorIndex === childrenElements.length &&
            childrenElements.length > 0 && <DropIndicatorLine />}
        </div>
      </SortableContext>
    </div>
  );
}

function SortableChild({
  child,
  index,
  siblingCount
}: {
  child: DataElement;
  index: number;
  siblingCount: number;
}) {
  // IMPORTANT: each child gets its own sortable wiring
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({
    id: child.id,
    data: { type: 'item', containerId: child.parentColumnId ?? 'canvas', element: child }
  });
  const isDraggingAny = useActiveDragElement((state) => Boolean(state.activeElement));
  const setCanvasElements = useCanvasElements((state) => state.setCanvasElements);
  const setSelectedElementId = useSelectedElement((state) => state.setSelectedElementId);
  const { canvasSize } = useToggleCanvasScreen();
  const htmlRootClasses = useMemo(
    () =>
      [
        extractRootClassNamesFromHtml(child.obj.htmlString),
        extractRootClassNamesFromHtml(child.obj.templateHtmlString)
      ]
        .filter(Boolean)
        .join(' '),
    [child.obj.htmlString, child.obj.templateHtmlString]
  );
  const classNameForPreview =
    `${child.classes ?? ''} ${child.obj.className ?? ''} ${htmlRootClasses}`.trim();
  const responsiveDisplay = resolveBootstrapDisplayForCanvas(classNameForPreview, canvasSize);

  const style = {
    transform: isDraggingAny ? undefined : CSS.Transform.toString(transform),
    transition: isDraggingAny ? undefined : transition,
    display: responsiveDisplay
  };

  const dragListeners = {
    ...listeners,
    onPointerDown: (event: ReactPointerEvent) => {
      const target = event.target as HTMLElement | null;
      const closestId = target?.closest('[data-dnd-id]')?.getAttribute('data-dnd-id');
      if (closestId && closestId !== child.id) return;
      setSelectedElementId(child.id);
      if (shouldIgnoreDragStart(event.target)) return;
      listeners?.onPointerDown?.(event);
    }
  };

  const canMoveUp = index > 0;
  const canMoveDown = index < siblingCount - 1;

  const moveElement = (direction: 'up' | 'down') => {
    setCanvasElements((items) => moveCanvasElement(items, child.id, direction));
  };

  const handleDuplicate = () => {
    setCanvasElements((items) => {
      const idx = items.findIndex((item) => item.id === child.id);
      if (idx === -1) return items;

      const source = items[idx];
      const newId = `${source.id}-copy-${Date.now()}`;
      const cloned: DataElement = {
        ...source,
        id: newId,
        parentColumnId: source.parentColumnId,
        obj: { ...source.obj, htmlId: undefined }
      };

      const next: DataElement[] = [];
      for (const item of items) {
        next.push(item);
        if (item.id === child.id) {
          next.push(cloned);
        }
      }
      return next;
    });
  };

  const handleDelete = () => {
    setCanvasElements((items) => items.filter((item) => item.id !== child.id));
  };

  const renderedHtml = buildElementHtml(child);
  const showParsleyPreview =
    hasParsley(renderedHtml) &&
    !['text', 'textarea', 'wysiwyg_basic', 'image', 'video'].includes(child.type);
  const blockPreview = (
    <ParsleyPreview
      html={renderedHtml}
      mode="isolated"
    />
  );

  return (
    <div
      ref={setNodeRef}
      style={style}
      data-dnd-id={child.id}
      data-dnd-container={child.parentColumnId ?? 'canvas'}
      className="relative group rounded-md cursor-grab active:cursor-grabbing transition-colors outline outline-1 outline-transparent hover:outline-slate-300 focus-within:outline-slate-400 will-change-transform touch-none"
      {...attributes}
      {...dragListeners}
    >
      <div className="absolute right-2 bottom-2 z-10 flex items-center gap-1 opacity-60 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100">
        <Button
          variant="ghost"
          size="icon-sm"
          disabled={!canMoveUp}
          className="h-7 w-7 text-muted-foreground hover:text-foreground hover:bg-transparent"
          aria-label="Move up"
          onClick={() => moveElement('up')}
        >
          <ArrowUp className="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          disabled={!canMoveDown}
          className="h-7 w-7 text-muted-foreground hover:text-foreground hover:bg-transparent"
          aria-label="Move down"
          onClick={() => moveElement('down')}
        >
          <ArrowDown className="size-4" />
        </Button>
        {child.type === 'design' && (
          <>
            <Button
              variant="ghost"
              className="hover:bg-muted"
              size="icon"
              onClick={handleDuplicate}
            >
              <Copy />
            </Button>
            <Button
              variant="ghost"
              className="hover:text-red-500 hover:bg-muted"
              size="icon-sm"
              onClick={handleDelete}
            >
              <Trash2 />
            </Button>
          </>
        )}
      </div>

      {child.type === 'text' &&
        (showParsleyPreview ? (
          <ParsleyPreview html={renderedHtml} />
        ) : (
          <TextInputElement
            elementId={child.id}
            defaultValue={child.obj.content}
          />
        ))}
      {child.type === 'textarea' &&
        (showParsleyPreview ? (
          <ParsleyPreview html={renderedHtml} />
        ) : (
          <ParagraphInputElement
            elementId={child.id}
            defaultValue={child.obj.content}
          />
        ))}
      {child.type === 'wysiwyg_basic' &&
        (showParsleyPreview ? (
          <ParsleyPreview html={renderedHtml} />
        ) : (
          <WYSIWYGElement elementId={child.id} />
        ))}
      {child.type === 'columns' && (
        <ColumnsPopover
          elementId={child.id}
          label={child.name || 'Columns'}
        >
          {child.obj.html}
        </ColumnsPopover>
      )}
      {child.type === 'block' && (
        <BlockPopover
          elementId={child.id}
          label={child.name || 'Block'}
        >
          {blockPreview}
        </BlockPopover>
      )}
      {child.type === 'design' && child.obj.html}
      {child.type === 'image' &&
        (showParsleyPreview ? (
          <ParsleyPreview html={renderedHtml} />
        ) : (
          <MediaInputElement
            elementId={child.id}
            kind="image"
          />
        ))}
      {child.type === 'video' &&
        (showParsleyPreview ? (
          <ParsleyPreview html={renderedHtml} />
        ) : (
          <MediaInputElement
            elementId={child.id}
            kind="video"
          />
        ))}
      {child.type === 'embed' && <EmbedInputElement elementId={child.id} />}
    </div>
  );
}

const sortableChildPropsEqual = (
  prev: { child: DataElement; index: number; siblingCount: number },
  next: { child: DataElement; index: number; siblingCount: number }
) =>
  prev.child === next.child &&
  prev.index === next.index &&
  prev.siblingCount === next.siblingCount;

const SortableChildMemo = memo(SortableChild, sortableChildPropsEqual);
