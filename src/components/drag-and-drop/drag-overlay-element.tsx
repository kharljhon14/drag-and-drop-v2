import { useMemo } from 'react';

import type { DataElement } from '@/const';
import { useParsleyPreview } from '@/hooks/api/render/use-parsley-preview';
import { buildElementHtml, hasParsley, sanitizePreviewHtml } from '@/lib/content-html';
import { PREVIEW_LOADING_HTML } from '@/lib/preview-loading';
import { cn } from '@/lib/utils';

interface Props {
  element: DataElement;
  variant?: 'palette' | 'canvas';
  size?: { width: number; height: number } | null;
}

const MAX_CANVAS_OVERLAY_HEIGHT = '70vh';

export function DragOverlayElement({ element, variant = 'palette', size }: Props) {
  const label = element.name || element.obj?.name || element.type;
  const typeLabel = element.type.replace(/_/g, ' ');
  const previewImage = element.obj?.previewImage;
  const baseHtml =
    element.preview || element.obj?.htmlString || buildElementHtml(element) || '';
  const shouldHydrate = useMemo(() => hasParsley(baseHtml), [baseHtml]);
  const parsleyPreview = useParsleyPreview(baseHtml, { enabled: shouldHydrate });
  const resolvedHtml = useMemo(() => {
    if (!baseHtml) return '';
    if (!shouldHydrate) return baseHtml;
    if (parsleyPreview.data !== undefined) return parsleyPreview.data;
    if (parsleyPreview.isFetching) return PREVIEW_LOADING_HTML;
    if (parsleyPreview.isError) return baseHtml;
    return PREVIEW_LOADING_HTML;
  }, [baseHtml, parsleyPreview.data, parsleyPreview.isError, parsleyPreview.isFetching, shouldHydrate]);
  const previewHtml = sanitizePreviewHtml(resolvedHtml);
  const isImageLike = element.type === 'image' || element.type === 'video';
  const isCanvas = variant === 'canvas';
  const overlayStyle =
    isCanvas && size
      ? { width: size.width, height: size.height, maxHeight: MAX_CANVAS_OVERLAY_HEIGHT }
      : undefined;

  const textPreview = element.obj?.content
    ? element.obj.content.replace(/<[^>]+>/g, '').trim()
    : '';

  return (
    <div
      className={cn(
        'pointer-events-none box-border rounded-2xl border border-blue-300/70 text-xs shadow-[0_22px_55px_rgba(15,23,42,0.18)] ring-2 ring-blue-400/40',
        isCanvas
          ? 'flex flex-col overflow-hidden bg-background/45 opacity-60 backdrop-blur-sm'
          : 'w-56 max-w-[220px] bg-background/90 opacity-85 backdrop-blur-md'
      )}
      style={overlayStyle}
    >
      <div className="flex items-center gap-2 border-b border-border/70 bg-background/80 px-3 py-2">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 shadow-inner dark:bg-emerald-400/10 dark:text-emerald-200">
          {element.icon}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-xs font-semibold text-foreground">{label}</div>
          <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
            {typeLabel}
          </div>
        </div>
      </div>
      <div className={cn('p-2', isCanvas ? 'flex-1 min-h-0' : '')}>
        <div
          className={cn(
            'w-full overflow-hidden rounded-xl border border-dashed border-border/70 bg-background/90',
            isCanvas ? 'h-full min-h-0' : 'h-14',
            previewImage ? 'p-0' : 'p-2'
          )}
        >
          {isImageLike && previewImage ? (
            <img
              src={previewImage}
              alt=""
              className="h-full w-full object-cover"
            />
          ) : previewHtml ? (
            <div
              className="h-full w-full text-[10px] text-muted-foreground line-clamp-4"
              dangerouslySetInnerHTML={{ __html: previewHtml }}
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center gap-2 text-[10px] text-muted-foreground">
              <span className="inline-flex h-2 w-2 rounded-full bg-muted/60 animate-pulse" />
              {textPreview ? textPreview.slice(0, 36) : 'Dragging...'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
