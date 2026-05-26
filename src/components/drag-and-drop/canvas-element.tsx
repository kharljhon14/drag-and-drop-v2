import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowDown, ArrowUp, Copy, Trash2 } from 'lucide-react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { memo, useMemo } from 'react';

import type { DataElement } from '@/const';
import { useActiveDragElement } from '@/hooks/drag-and-drop/use-active-drag-element';
import { useCanvasElements } from '@/hooks/drag-and-drop/use-canvas-elements';
import { useSelectedElement } from '@/hooks/drag-and-drop/use-selected-element';
import { useToggleCanvasScreen } from '@/hooks/use-toggle-canvas-screen';
import { parseBlockParsley } from '@/lib/block-variants';
import {
  extractRootClassNamesFromHtml,
  resolveBootstrapDisplayForCanvas
} from '@/lib/bootstrap-display';
import { buildElementHtml, hasParsley } from '@/lib/content-html';
import { moveCanvasElement, shouldIgnoreDragStart } from '@/lib/drag-and-drop';

import ParsleyPreview from '../preview/parsley-preview';
import { Button } from '../ui/button';
import {
  BlockPopover,
  isVariantPlaceholderHtml,
  REQUIRED_FIELDS_PLACEHOLDER_HTML,
  SELECT_VARIANT_PLACEHOLDER_HTML
} from './block-popover';
import { ColumnsPopover } from './columns-popover';
import EmbedInputElement from './embed-input-element';
import MediaInputElement from './media-input-element';
import ParagraphInputElement from './paragraph-input-element';
import TextInputElement from './text-input-element';
import WYSIWYGElement from './wysiwyg-element';
interface Props {
  element: DataElement;
  index: number;
  siblingCount: number;
}

export const CanvasElement = memo(function CanvasElement({ element, index, siblingCount }: Props) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({
    id: element.id,
    data: { type: 'item', containerId: element.parentColumnId ?? 'canvas', element }
  });
  const isDraggingAny = useActiveDragElement((state) => Boolean(state.activeElement));
  const setCanvasElements = useCanvasElements((state) => state.setCanvasElements);
  const setSelectedElementId = useSelectedElement((state) => state.setSelectedElementId);
  const { canvasSize } = useToggleCanvasScreen();
  const htmlRootClasses = useMemo(
    () =>
      [
        extractRootClassNamesFromHtml(element.obj.htmlString),
        extractRootClassNamesFromHtml(element.obj.templateHtmlString)
      ]
        .filter(Boolean)
        .join(' '),
    [element.obj.htmlString, element.obj.templateHtmlString]
  );
  const classNameForPreview =
    `${element.classes ?? ''} ${element.obj.className ?? ''} ${htmlRootClasses}`.trim();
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
      const isHandleDrag = Boolean(target?.closest('[data-dnd-handle="true"]'));
      const closestId = target?.closest('[data-dnd-id]')?.getAttribute('data-dnd-id');
      if (closestId && closestId !== element.id) return;
      setSelectedElementId(element.id);
      if (isHandleDrag) {
        listeners?.onPointerDown?.(event);
        return;
      }
      if (shouldIgnoreDragStart(event.target)) return;
      listeners?.onPointerDown?.(event);
    }
  };

  const canMoveUp = index > 0;
  const canMoveDown = index < siblingCount - 1;

  const moveElement = (direction: 'up' | 'down') => {
    setCanvasElements((items) => moveCanvasElement(items, element.id, direction));
  };

  const handleDuplicate = () => {
    setCanvasElements((items) => {
      const idx = items.findIndex((item) => item.id === element.id);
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
        if (item.id === element.id) {
          next.push(cloned);
        }
      }
      return next;
    });
  };

  const handleDelete = () => {
    setCanvasElements((items) => items.filter((item) => item.id !== element.id));
  };

  const blockVariantZuid = useMemo(() => {
    if (element.type !== 'block') return '';
    if (element.obj.blockVariantZuid) return element.obj.blockVariantZuid;
    const source =
      element.obj.templateContent ?? element.obj.content ?? element.obj.htmlString ?? '';
    return parseBlockParsley(source).variantZuid ?? '';
  }, [
    element.type,
    element.obj.blockVariantZuid,
    element.obj.content,
    element.obj.htmlString,
    element.obj.templateContent
  ]);

  const renderedHtml = useMemo(() => {
    if (element.type !== 'block') return buildElementHtml(element);
    const htmlString = element.obj.htmlString ?? '';
    if (element.obj.blockHasMissingRequiredFields && !element.obj.blockFieldsReadOnly) {
      return REQUIRED_FIELDS_PLACEHOLDER_HTML;
    }
    const hasVariant = Boolean(blockVariantZuid);
    if (!hasVariant) {
      return isVariantPlaceholderHtml(htmlString)
        ? htmlString
        : SELECT_VARIANT_PLACEHOLDER_HTML;
    }
    if (isVariantPlaceholderHtml(htmlString)) {
      return buildElementHtml(element);
    }
    return htmlString || buildElementHtml(element);
  }, [blockVariantZuid, element]);
  const shouldRenderBlockPlaceholder = element.type === 'block' && isVariantPlaceholderHtml(renderedHtml);
  const showParsleyPreview =
    hasParsley(renderedHtml) &&
    !['text', 'textarea', 'wysiwyg_basic', 'image', 'video'].includes(element.type);
  const isInlineTextEditor = ['text', 'textarea', 'wysiwyg_basic'].includes(element.type);
  const wrapperOutlineClass = isInlineTextEditor
    ? 'outline-none'
    : 'outline outline-1 outline-transparent hover:outline-slate-300 focus-within:outline-slate-400';
  const blockPreview = shouldRenderBlockPlaceholder ? (
    <div
      data-canvas-preview="true"
      dangerouslySetInnerHTML={{ __html: renderedHtml }}
    />
  ) : (
    <ParsleyPreview
      html={renderedHtml}
      mode="isolated"
      showMissingRequiredFieldsPlaceholder
    />
  );

  return (
    <div
      ref={setNodeRef}
      style={style}
      data-dnd-id={element.id}
      data-dnd-container={element.parentColumnId ?? 'canvas'}
      className={`relative group rounded-md cursor-grab active:cursor-grabbing transition-colors will-change-transform touch-none ${wrapperOutlineClass}`}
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
        {element.type === 'design' && (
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
      {element.type === 'text' &&
        (showParsleyPreview ? (
          <ParsleyPreview html={renderedHtml} />
        ) : (
          <TextInputElement
            elementId={element.id}
            defaultValue={element.obj.content}
          />
        ))}
      {element.type === 'textarea' &&
        (showParsleyPreview ? (
          <ParsleyPreview html={renderedHtml} />
        ) : (
          <ParagraphInputElement
            elementId={element.id}
            defaultValue={element.obj.content}
          />
        ))}
      {element.type === 'wysiwyg_basic' &&
        (showParsleyPreview ? (
          <ParsleyPreview html={renderedHtml} />
        ) : (
          <WYSIWYGElement elementId={element.id} />
        ))}
      {element.type === 'columns' && (
        <ColumnsPopover
          elementId={element.id}
          label={element.name || 'Columns'}
        >
          {element.obj.html}
        </ColumnsPopover>
      )}
      {element.type === 'block' && (
        <BlockPopover
          elementId={element.id}
          label={element.name || 'Block'}
        >
          {blockPreview}
        </BlockPopover>
      )}
      {element.type === 'design' && element.obj.html}
      {element.type === 'image' &&
        (showParsleyPreview ? (
          <ParsleyPreview html={renderedHtml} />
        ) : (
          <MediaInputElement
            elementId={element.id}
            kind="image"
          />
        ))}
      {element.type === 'video' &&
        (showParsleyPreview ? (
          <ParsleyPreview html={renderedHtml} />
        ) : (
          <MediaInputElement
            elementId={element.id}
            kind="video"
          />
        ))}
      {element.type === 'embed' && <EmbedInputElement elementId={element.id} />}
    </div>
  );
});
