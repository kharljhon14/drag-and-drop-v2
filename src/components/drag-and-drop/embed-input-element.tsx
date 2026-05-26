import { Copy, Trash2 } from 'lucide-react';
import { type CSSProperties, useCallback, useEffect, useMemo, useState } from 'react';

import type { DataElement } from '@/const';
import { useCanvasElements } from '@/hooks/drag-and-drop/use-canvas-elements';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { parseInlineStyle } from '@/lib/inline-style';
import { cn } from '@/lib/utils';

import ParsleyPreview from '../preview/parsley-preview';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '../ui/dialog';
import { HtmlCodeEditor } from '../ui/html-code-editor';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { PropertiesSection } from '../ui/properties-section';
import {
  Sheet,
  SheetContent,
  sheetPanelClass,
  SheetTrigger
} from '../ui/sheet';
import { StyleEditorDialog } from '../ui/style-editor-dialog';
import ClassSelector from './class-selector';
import SpacingControls from './spacing-controls';

interface Props {
  elementId: string;
  mode?: 'canvas' | 'panel';
}

const toKebabCase = (value: string) => value.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`);

const buildInlineStyleString = (style: Record<string, string | number>) =>
  Object.entries(style)
    .filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== '')
    .map(([key, value]) => {
      const cssKey = key.startsWith('--') ? key : toKebabCase(key);
      return `${cssKey}:${String(value).trim()}`;
    })
    .join(';');

const buildEmbedHtmlString = (
  value: string,
  className?: string,
  inlineStyle?: string,
  htmlId?: string
) => {
  const trimmed = value.trim();
  const displayClassPattern =
    /^d-(?:(?:sm|md|lg|xl|xxl)-)?(?:none|inline|inline-block|block|grid|inline-grid|table|table-row|table-cell|flex|inline-flex)$/;
  const extractDisplayClasses = (rawHtml: string) => {
    if (!rawHtml || typeof DOMParser === 'undefined') return '';
    try {
      const doc = new DOMParser().parseFromString(rawHtml, 'text/html');
      const first = doc.body.firstElementChild;
      if (!first) return '';
      return Array.from(first.classList)
        .filter((token) => displayClassPattern.test(token))
        .join(' ');
    } catch {
      return '';
    }
  };
  const baseClass = trimmed ? '' : 'text-muted-foreground text-xs font-mono';
  const embeddedDisplayClasses = trimmed.includes('<') ? extractDisplayClasses(trimmed) : '';
  const combinedClass = [baseClass, className, embeddedDisplayClasses].filter(Boolean).join(' ');
  const classAttr = combinedClass ? ` class="${combinedClass}"` : '';
  const styleAttr = inlineStyle ? ` style="${inlineStyle}"` : '';
  const idAttr = htmlId ? ` id="${htmlId}"` : '';
  if (!trimmed) {
    return `<div${idAttr}${classAttr}${styleAttr}><code>&lt;iframe src="..."&gt;&lt;/iframe&gt;</code></div>`;
  }
  if (trimmed.includes('<') && !classAttr && !styleAttr && !idAttr) {
    return trimmed;
  }
  const inner = trimmed.includes('<') ? trimmed : `<div>${trimmed}</div>`;
  return `<div${idAttr}${classAttr}${styleAttr}>${inner}</div>`;
};

export default function EmbedInputElement({ elementId, mode = 'canvas' }: Props) {
  const setCanvasElements = useCanvasElements((state) => state.setCanvasElements);
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const showSheet = mode === 'canvas' && isMobile;
  const isOpen = showSheet ? open : false;
  const [editorOpen, setEditorOpen] = useState(false);

  const currentElement = useCanvasElements(
    useCallback(
      (state) => state.canvasElements.find((item) => item.id === elementId),
      [elementId]
    )
  );

  const content = currentElement?.obj.content ?? '';
  const customClassName = currentElement?.obj.className ?? '';
  const customStyle = currentElement?.obj.inlineStyle ?? '';
  const customId = currentElement?.obj.htmlId ?? '';
  const [draftHtml, setDraftHtml] = useState(content);
  const previewHtml =
    currentElement?.obj.htmlString ??
    buildEmbedHtmlString(content, customClassName, customStyle, customId);
  const inlineStyle = useMemo(() => parseInlineStyle(customStyle), [customStyle]);

  useEffect(() => {
    if (!editorOpen) {
      setDraftHtml(content);
    }
  }, [content, editorOpen]);

  const updateElement = (updates: Partial<DataElement['obj']>) => {
    setCanvasElements((items) =>
      items.map((item) =>
        item.id === elementId
          ? (() => {
              const nextObj = { ...item.obj, ...updates };
              if ('content' in updates && updates.content !== undefined) {
                nextObj.templateContent = updates.templateContent ?? updates.content;
              }
              if ('htmlString' in updates && updates.htmlString !== undefined) {
                nextObj.templateHtmlString = updates.templateHtmlString ?? updates.htmlString;
              }
              if ('htmlString' in updates) {
                nextObj.html = <div dangerouslySetInnerHTML={{ __html: updates.htmlString ?? '' }} />;
              }
              return { ...item, obj: nextObj };
            })()
          : item
      )
    );
  };

  const openHtmlEditor = () => {
    setDraftHtml(content);
    setEditorOpen(true);
  };

  const applyHtmlEditor = () => {
    updateElement({
      content: draftHtml,
      htmlString: buildEmbedHtmlString(draftHtml, customClassName, customStyle, customId)
    });
    setEditorOpen(false);
  };

  const updateInlineStyleProperty = (key: keyof CSSProperties, value: string) => {
    const nextStyle = { ...inlineStyle } as Record<string, string>;
    if (!value) {
      delete nextStyle[key as string];
    } else {
      nextStyle[key as string] = value;
    }
    const inlineStyleValue = buildInlineStyleString(nextStyle);
    updateElement({
      inlineStyle: inlineStyleValue,
      htmlString: buildEmbedHtmlString(content, customClassName, inlineStyleValue, customId)
    });
  };

  const panelContent = (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-lg font-semibold text-foreground">Embed</p>
        <div>
          <Button
            variant="ghost"
            className="hover:bg-muted"
            size="icon"
            onClick={() => {
              setCanvasElements((items) => {
                const idx = items.findIndex((item) => item.id === elementId);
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
                  if (item.id === elementId) {
                    next.push(cloned);
                  }
                }
                return next;
              });
            }}
          >
            <Copy />
          </Button>
          <Button
            variant="ghost"
            className="hover:text-red-500 hover:bg-muted"
            size="icon-sm"
            onClick={() => {
              setCanvasElements((items) => items.filter((item) => item.id !== elementId));
            }}
          >
            <Trash2 />
          </Button>
        </div>
      </div>
      <PropertiesSection title="Content">
        <div className="space-y-3">
          <Label
            htmlFor={`embed-editor-${elementId}`}
            className="text-xs font-semibold"
          >
            HTML Editor
          </Label>
          <div className="rounded-md border border-border/70 bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            {content.trim()
              ? `${content.trim().slice(0, 120)}${content.trim().length > 120 ? '…' : ''}`
              : 'No HTML set'}
          </div>
          <Button
            type="button"
            variant="outline"
            className="justify-start"
            onClick={openHtmlEditor}
          >
            Open HTML Editor
          </Button>
        </div>
      </PropertiesSection>

      <PropertiesSection title="Styles">
        <SpacingControls
          values={inlineStyle}
          onChange={(key, value) => updateInlineStyleProperty(key, value)}
        />
      </PropertiesSection>

      <PropertiesSection title="Advanced styles">
        <div className="space-y-3">
          <ClassSelector
            id={`classes-${elementId}`}
            value={customClassName}
            onChange={(value) => {
              updateElement({
                className: value,
                htmlString: buildEmbedHtmlString(content, value, customStyle, customId)
              });
            }}
          />
          <StyleEditorDialog
            id={`style-${elementId}`}
            value={customStyle}
            hint="Inline CSS (e.g. max-width: 640px; margin: 0 auto;)"
            onApply={(nextStyle) => {
              updateElement({
                inlineStyle: nextStyle,
                htmlString: buildEmbedHtmlString(content, customClassName, nextStyle, customId)
              });
            }}
          />
          <div>
            <Label
              htmlFor={`html-id-${elementId}`}
              className="text-xs mb-1 font-semibold"
            >
              ID
            </Label>
            <Input
              id={`html-id-${elementId}`}
              value={customId}
              onChange={(event) => {
                const nextId = event.target.value;
                updateElement({
                  htmlId: nextId,
                  htmlString: buildEmbedHtmlString(content, customClassName, customStyle, nextId)
                });
              }}
            />
            <Label
              htmlFor={`html-id-${elementId}`}
              className="text-xs mt-1 text-muted-foreground"
            >
              Unique HTML ID
            </Label>
          </div>
        </div>
      </PropertiesSection>
    </div>
  );

  const editorDialog = (
    <Dialog
      open={editorOpen}
      onOpenChange={setEditorOpen}
    >
      <DialogContent className="w-[min(56rem,calc(100vw-2rem))] max-w-[calc(100vw-2rem)] overflow-hidden sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>HTML Editor</DialogTitle>
        </DialogHeader>
        <div className="min-w-0 space-y-2">
          <Label
            htmlFor={`embed-editor-${elementId}`}
            className="text-xs font-semibold"
          >
            Embed HTML
          </Label>
          <HtmlCodeEditor
            value={draftHtml}
            onChange={setDraftHtml}
            height="320px"
            className="text-xs"
          />
          <p className="text-xs text-muted-foreground">
            Changes apply when you click Apply.
          </p>
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            onClick={() => setEditorOpen(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={applyHtmlEditor}
          >
            Apply
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );

  const preview = (
    <div
      className={cn(
        'rounded-md transition-colors',
        'outline outline-1',
        isOpen ? 'outline-neutral-300' : 'outline-transparent hover:outline-neutral-300'
      )}
    >
      <ParsleyPreview
        html={previewHtml}
        mode="isolated"
      />
    </div>
  );

  if (mode === 'panel') {
    return (
      <>
        {panelContent}
        {editorDialog}
      </>
    );
  }

  if (!showSheet) {
    return preview;
  }

  return (
    <>
      <Sheet
        open={open}
        onOpenChange={setOpen}
        modal={isMobile}
      >
        <SheetTrigger asChild>{preview}</SheetTrigger>
        <SheetContent
          side="right"
          className={sheetPanelClass}
        >
          {panelContent}
        </SheetContent>
      </Sheet>
      {editorDialog}
    </>
  );
}
