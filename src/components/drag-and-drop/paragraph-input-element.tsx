import { Bold, Copy, Italic, Strikethrough, Trash2, Underline } from 'lucide-react';
import { type CSSProperties,useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { DataElement } from '@/const';
import { useParsleyPreview } from '@/hooks/api/render/use-parsley-preview';
import { useStyleVariableColors } from '@/hooks/api/settings/use-style-variable-colors';
import { useCanvasElements } from '@/hooks/drag-and-drop/use-canvas-elements';
import { useDebouncedCallback } from '@/hooks/use-debounced-callback';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useIsMobile } from '@/hooks/use-is-mobile';
import { hasParsley } from '@/lib/content-html';
import { parseInlineStyle } from '@/lib/inline-style';
import {
  extractParsleyBindings,
  hasParsleyBinding,
  parseParsleyBinding,
  stripParsleyBindings
} from '@/lib/parsley-binding';
import { PREVIEW_LOADING_HTML } from '@/lib/preview-loading';
import { cn } from '@/lib/utils';

import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { PropertiesSection } from '../ui/properties-section';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '../ui/select';
import { Sheet, SheetContent, sheetPanelClass, SheetTrigger } from '../ui/sheet';
import { StyleEditorDialog } from '../ui/style-editor-dialog';
import { Textarea } from '../ui/textarea';
import ClassSelector from './class-selector';
import ConnectContentMenu from './connect-content-menu';
import SpacingControls from './spacing-controls';

interface Props {
  defaultValue?: string;
  elementId: string;
  mode?: 'canvas' | 'panel';
}


const mergeClassNames = (...values: Array<string | undefined>) => {
  const tokens = values
    .flatMap((value) => (value ? value.split(/[\s,]+/) : []))
    .map((token) => token.trim())
    .filter(Boolean);
  return Array.from(new Set(tokens)).join(' ');
};

const toKebabCase = (value: string) => value.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`);

const buildInlineStyleString = (style: Record<string, string | number>) =>
  Object.entries(style)
    .filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== '')
    .map(([key, value]) => {
      const cssKey = key.startsWith('--') ? key : toKebabCase(key);
      return `${cssKey}:${String(value).trim()}`;
    })
    .join(';');
const extractTextContent = (html?: string) => {
  if (!html) return '';
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return doc.body.textContent?.trim() ?? '';
  }
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
};

const EMPTY_COLOR_OPTIONS: Array<{ value: string; label: string; name: string; zuid: string }> = [];
const DEFAULT_TEXT_COLOR = '#1c1b1f';


export default function ParagraphInputElement({
  defaultValue,
  elementId,
  mode = 'canvas'
}: Props) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const lastManualValueRef = useRef<string>('');
  const setCanvasElements = useCanvasElements((state) => state.setCanvasElements);

  const [value, setValue] = useState(defaultValue ?? '');
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const showSheet = mode === 'canvas' && isMobile;
  const isOpen = showSheet ? open : false;

  const currentElement = useCanvasElements(
    useCallback(
      (state) => state.canvasElements.find((item) => item.id === elementId),
      [elementId]
    )
  );

  useEffect(() => {
    const nextValue = currentElement?.obj.content ?? defaultValue ?? '';
    setValue(nextValue);
    if (!hasParsley(nextValue)) {
      lastManualValueRef.current = nextValue;
    }
  }, [currentElement?.obj.content, defaultValue]);

  const customStyle = currentElement?.obj.inlineStyle ?? '';
  const customId = currentElement?.obj.htmlId ?? '';
  const customClassName = currentElement?.obj.className ?? '';
  const bindingSource =
    currentElement?.obj.templateContent ??
    currentElement?.obj.templateHtmlString ??
    currentElement?.obj.content ??
    '';
  const persistedManualValue = currentElement?.obj.manualContent ?? '';
  const binding = useMemo(
    () => parseParsleyBinding(bindingSource),
    [bindingSource]
  );
  const isConnected = hasParsleyBinding(bindingSource);
  const bindingTokens = useMemo(() => extractParsleyBindings(bindingSource), [bindingSource]);
  const bindingLabel = binding
    ? bindingTokens.length > 1
      ? `${bindingTokens.length} connected fields`
      : `${binding.model}.${binding.field}${binding.modifier ? `.${binding.modifier}()` : ''}`
    : bindingTokens.length > 1
      ? `${bindingTokens.length} connected fields`
      : 'Dynamic content';
  const styleVariableColors = useStyleVariableColors();
  const parsedInlineStyle = useMemo(() => parseInlineStyle(customStyle), [customStyle]);
  const fontSizeValue =
    typeof parsedInlineStyle.fontSize === 'string'
      ? parsedInlineStyle.fontSize.replace('px', '')
      : '';
  const textColorValue =
    typeof parsedInlineStyle.color === 'string' ? parsedInlineStyle.color : '';
  const bgColorValue =
    typeof parsedInlineStyle.backgroundColor === 'string'
      ? parsedInlineStyle.backgroundColor
      : '';
  const fontWeightValue =
    typeof parsedInlineStyle.fontWeight === 'string' ? parsedInlineStyle.fontWeight : '';
  const fontStyleValue =
    typeof parsedInlineStyle.fontStyle === 'string' ? parsedInlineStyle.fontStyle : '';
  const textAlignValue =
    typeof parsedInlineStyle.textAlign === 'string' ? parsedInlineStyle.textAlign : '';
  const textDecorationValue =
    typeof parsedInlineStyle.textDecoration === 'string'
      ? parsedInlineStyle.textDecoration
      : '';
  const decorationTokens = textDecorationValue
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token && token !== 'none');
  const isBold =
    fontWeightValue === 'bold' ||
    (Number(fontWeightValue) >= 600 && !Number.isNaN(Number(fontWeightValue)));
  const isItalic = fontStyleValue === 'italic';
  const isUnderline = decorationTokens.includes('underline');
  const isStrike = decorationTokens.includes('line-through');
  const colorOptions = styleVariableColors.data ?? EMPTY_COLOR_OPTIONS;
  const textColorOptions = useMemo(
    () => colorOptions.filter((option) => option.value !== DEFAULT_TEXT_COLOR),
    [colorOptions]
  );
  const colorLabelByValue = useMemo(
    () =>
      colorOptions.reduce<Record<string, string>>((acc, option) => {
        acc[option.value] = option.label;
        return acc;
      }, {}),
    [colorOptions]
  );
  const availableColorValues = useMemo(
    () => new Set(colorOptions.map((option) => option.value)),
    [colorOptions]
  );
  const textColorSelectValue =
    textColorValue && availableColorValues.has(textColorValue.toLowerCase())
      ? textColorValue.toLowerCase()
      : DEFAULT_TEXT_COLOR;
  const bgColorSelectValue =
    bgColorValue && availableColorValues.has(bgColorValue.toLowerCase())
      ? bgColorValue.toLowerCase()
      : 'default';
  const hasColorOptions = colorOptions.length > 0;
  const isColorLoading = styleVariableColors.isLoading;

  const editorClassName = 'border-0 outline-none bg-transparent w-full whitespace-pre-wrap m-0';
  const contentForStyle = currentElement?.obj.content ?? value ?? defaultValue ?? '';

  const updateElementMeta = (updates: Partial<DataElement['obj']>) => {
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
              return { ...item, obj: nextObj };
            })()
          : item
      )
    );
  };

  const buildHtmlString = useCallback(
    (content: string, overrides?: { className?: string; inlineStyle?: string; htmlId?: string }) => {
      const className = mergeClassNames(overrides?.className ?? customClassName);
      const inlineStyle = overrides?.inlineStyle ?? customStyle;
      const htmlId = overrides?.htmlId ?? customId;
      const classAttr = className ? ` class="${className}"` : '';
      const styleAttr = inlineStyle ? ` style="${inlineStyle}"` : '';
      const idAttr = htmlId ? ` id="${htmlId}"` : '';
      return `<p${idAttr}${classAttr}${styleAttr}>${content}</p>`;
    },
    [customClassName, customStyle, customId]
  );

  const htmlForPreview = useMemo(
    () =>
      buildHtmlString(value || defaultValue || 'Paragraph', {
        className: customClassName,
        inlineStyle: customStyle,
        htmlId: customId
      }),
    [value, defaultValue, customClassName, customStyle, customId, buildHtmlString]
  );
  const debouncedPreviewHtml = useDebouncedValue(htmlForPreview, 250);
  const shouldHydrate = useMemo(() => hasParsley(debouncedPreviewHtml), [debouncedPreviewHtml]);
  const parsleyPreview = useParsleyPreview(debouncedPreviewHtml, { enabled: shouldHydrate });
  const resolvedHtml = useMemo(() => {
    if (!hasParsley(htmlForPreview)) return htmlForPreview;
    if (!shouldHydrate) return PREVIEW_LOADING_HTML;
    if (!parsleyPreview.data && parsleyPreview.isFetching) {
      return PREVIEW_LOADING_HTML;
    }
    return parsleyPreview.data ?? debouncedPreviewHtml;
  }, [
    debouncedPreviewHtml,
    htmlForPreview,
    parsleyPreview.data,
    parsleyPreview.isFetching,
    shouldHydrate
  ]);

  const debouncedUpdate = useDebouncedCallback(
    (content: string) => {
      updateElementMeta({
        content,
        manualContent: hasParsley(content) ? persistedManualValue : content,
        htmlString: buildHtmlString(content)
      });
    },
    120
  );

  const updateInlineStyleValue = (nextValue: string) => {
    const nextStyle = buildInlineStyleString({
      ...parsedInlineStyle,
      fontSize: nextValue ? `${nextValue}px` : ''
    });
    updateElementMeta({
      inlineStyle: nextStyle,
      htmlString: buildHtmlString(contentForStyle, { inlineStyle: nextStyle })
    });
  };

  const updateInlineStyleProperty = (key: keyof CSSProperties, value: string) => {
    const nextStyle = { ...parsedInlineStyle } as Record<string, string>;
    if (!value) {
      delete nextStyle[key as string];
    } else {
      nextStyle[key as string] = value;
    }
    const inlineStyle = buildInlineStyleString(nextStyle);
    updateElementMeta({
      inlineStyle,
      htmlString: buildHtmlString(contentForStyle, { inlineStyle })
    });
  };

  const toggleTextDecoration = (token: string) => {
    const next = new Set(decorationTokens);
    if (next.has(token)) {
      next.delete(token);
    } else {
      next.add(token);
    }
    updateInlineStyleProperty('textDecoration', Array.from(next).join(' '));
  };

  const handleConnect = (parsley: string) => {
    debouncedUpdate.cancel();
    const nextManualValue = isConnected
      ? persistedManualValue || lastManualValueRef.current || ''
      : stripParsleyBindings(contentForStyle).trim() || contentForStyle;
    lastManualValueRef.current = nextManualValue;
    const nextValue = parsley;
    setValue(nextValue);
    const nextHtml = buildHtmlString(nextValue);
    updateElementMeta({
      content: nextValue,
      templateContent: nextValue,
      manualContent: nextManualValue,
      htmlString: nextHtml,
      templateHtmlString: nextHtml
    });
  };

  const handleDisconnect = () => {
    debouncedUpdate.cancel();
    const fallback = defaultValue ?? 'Paragraph';
    const sourceValue =
      currentElement?.obj.templateContent ?? currentElement?.obj.content ?? value;
    const stripped = stripParsleyBindings(sourceValue);
    const nextValue =
      stripped.trim().length > 0
        ? stripped
        : persistedManualValue || lastManualValueRef.current || connectedPreviewText || fallback;
    setValue(nextValue);
    const nextHtml = buildHtmlString(nextValue);
    updateElementMeta({
      content: nextValue,
      templateContent: nextValue,
      manualContent: nextValue,
      htmlString: nextHtml,
      templateHtmlString: nextHtml
    });
  };
  const connectedPreviewText = useMemo(() => {
    if (!isConnected) return '';
    return extractTextContent(resolvedHtml) || persistedManualValue || bindingSource || bindingLabel;
  }, [bindingLabel, bindingSource, isConnected, persistedManualValue, resolvedHtml]);
  const inputValue = isConnected ? connectedPreviewText : value;

  const panelContent = (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <p className="text-lg font-semibold text-foreground">Paragraph</p>
        <div className="flex items-center gap-1">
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
                  obj: {
                    ...source.obj,
                    content: value,
                    htmlString: buildHtmlString(value),
                    templateContent: value,
                    templateHtmlString: buildHtmlString(value),
                    htmlId: undefined
                  }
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
        <Label
          htmlFor={`paragraph-value-${elementId}`}
          className="text-xs mb-1 font-semibold"
        >
          Text
        </Label>
        <div className="relative">
          <Textarea
            ref={textareaRef}
            id={`paragraph-value-${elementId}`}
            value={inputValue}
            className={cn(isConnected && 'text-foreground')}
            onChange={(event) => {
              if (isConnected) return;
              const manualValue = event.target.value;
              lastManualValueRef.current = manualValue;
              setValue(manualValue);
              debouncedUpdate.run(manualValue);
            }}
            onBlur={() => debouncedUpdate.flush()}
            disabled={isConnected}
          />
        </div>
        <div className="mt-3 space-y-2">
          <Label className="text-xs font-semibold">Connect Content</Label>
          <div className="flex items-center justify-between gap-2">
            <ConnectContentMenu
              fieldTypes={[
                'text',
                'textarea',
                'wysiwyg_basic',
                'wysiwyg_advanced',
                'article_writer',
                'rich',
                'markdown'
              ]}
              onSelect={(parsley) => handleConnect(parsley)}
            />
            {isConnected && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="text-muted-foreground hover:text-foreground"
                onClick={handleDisconnect}
              >
                Disconnect
              </Button>
            )}
          </div>
          {isConnected && (
            <p className="text-xs text-emerald-700">Connected value: {connectedPreviewText}</p>
          )}
        </div>
      </PropertiesSection>

      <PropertiesSection title="Styles">
        <div className="space-y-3">
          <div className="space-y-3 rounded-lg border border-border/70 bg-background/70 p-3">
            <Label className="text-xs font-semibold">Typography</Label>
            <div>
              <Label
                htmlFor={`font-size-${elementId}`}
                className="text-xs mb-1 text-muted-foreground"
              >
                Font Size (px)
              </Label>
              <Input
                id={`font-size-${elementId}`}
                type="number"
                value={fontSizeValue}
                placeholder="Default"
                min={1}
                onChange={(event) => updateInlineStyleValue(event.target.value)}
              />
            </div>
            <div className="flex items-center justify-between gap-3">
              <Label className="text-xs text-muted-foreground">Formatting</Label>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="icon-sm"
                  variant={isBold ? 'secondary' : 'outline'}
                  aria-pressed={isBold}
                  className={cn('h-8 w-8')}
                  onClick={() =>
                    updateInlineStyleProperty('fontWeight', isBold ? '' : '700')
                  }
                >
                  <Bold className="size-4" />
                </Button>
                <Button
                  type="button"
                  size="icon-sm"
                  variant={isItalic ? 'secondary' : 'outline'}
                  aria-pressed={isItalic}
                  className={cn('h-8 w-8')}
                  onClick={() =>
                    updateInlineStyleProperty('fontStyle', isItalic ? '' : 'italic')
                  }
                >
                  <Italic className="size-4" />
                </Button>
                <Button
                  type="button"
                  size="icon-sm"
                  variant={isUnderline ? 'secondary' : 'outline'}
                  aria-pressed={isUnderline}
                  className={cn('h-8 w-8')}
                  onClick={() => toggleTextDecoration('underline')}
                >
                  <Underline className="size-4" />
                </Button>
                <Button
                  type="button"
                  size="icon-sm"
                  variant={isStrike ? 'secondary' : 'outline'}
                  aria-pressed={isStrike}
                  className={cn('h-8 w-8')}
                  onClick={() => toggleTextDecoration('line-through')}
                >
                  <Strikethrough className="size-4" />
                </Button>
              </div>
            </div>
            <div className="grid gap-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs mb-1 text-muted-foreground">Text Color</Label>
                  <Select
                    value={textColorSelectValue}
                    onValueChange={(value) => updateInlineStyleProperty('color', value)}
                    disabled={isColorLoading || !hasColorOptions}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue
                        className="w-full"
                        placeholder={isColorLoading ? 'Loading colors...' : 'Select color'}
                      >
                        {textColorSelectValue === DEFAULT_TEXT_COLOR
                          ? 'Default'
                          : colorLabelByValue[textColorSelectValue]}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value={DEFAULT_TEXT_COLOR}>Default</SelectItem>
                        {textColorOptions.map((option) => (
                          <SelectItem
                            key={option.zuid || `${option.name}-${option.value}`}
                            value={option.value}
                          >
                            <span className="flex items-center gap-2">
                              <span
                                className="inline-flex size-3 rounded-sm border border-border/70"
                                style={{ backgroundColor: option.value }}
                              />
                              <span>{option.label}</span>
                            </span>
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-xs mb-1 text-muted-foreground">Background Color</Label>
                  <Select
                    value={bgColorSelectValue}
                    onValueChange={(value) =>
                      updateInlineStyleProperty(
                        'backgroundColor',
                        value === 'default' ? '' : value
                      )
                    }
                    disabled={isColorLoading || !hasColorOptions}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue
                        className="w-full"
                        placeholder={isColorLoading ? 'Loading colors...' : 'Select color'}
                      >
                        {bgColorSelectValue === 'default'
                          ? 'Default'
                          : colorLabelByValue[bgColorSelectValue]}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="default">Default</SelectItem>
                        {colorOptions.map((option) => (
                          <SelectItem
                            key={`bg-${option.zuid || `${option.name}-${option.value}`}`}
                            value={option.value}
                          >
                            <span className="flex items-center gap-2">
                              <span
                                className="inline-flex size-3 rounded-sm border border-border/70"
                                style={{ backgroundColor: option.value }}
                              />
                              <span>{option.label}</span>
                            </span>
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="min-w-0">
                  <Label className="text-xs mb-1 text-muted-foreground">Font Weight</Label>
                  <Select
                    value={fontWeightValue || 'default'}
                    onValueChange={(val) =>
                      updateInlineStyleProperty(
                        'fontWeight',
                        val === 'default' ? '' : val
                      )
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Default" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="default">Default</SelectItem>
                        {['100', '200', '300', '400', '500', '600', '700', '800', '900'].map(
                          (weight) => (
                            <SelectItem
                              key={weight}
                              value={weight}
                            >
                              {weight}
                            </SelectItem>
                          )
                        )}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>
                <div className="min-w-0">
                  <Label className="text-xs mb-1 text-muted-foreground">Text Align</Label>
                  <Select
                    value={textAlignValue || 'default'}
                    onValueChange={(val) =>
                      updateInlineStyleProperty('textAlign', val === 'default' ? '' : val)
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Default" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="default">Default</SelectItem>
                        <SelectItem value="left">Left</SelectItem>
                        <SelectItem value="center">Center</SelectItem>
                        <SelectItem value="right">Right</SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-border/70 bg-background/70 p-3">
            <SpacingControls
              values={parsedInlineStyle}
              onChange={updateInlineStyleProperty}
            />
          </div>
        </div>
      </PropertiesSection>

      <PropertiesSection title="Advanced styles">
        <div className="space-y-3">
          <ClassSelector
            id={`classes-${elementId}`}
            value={customClassName}
            onChange={(nextClass) => {
              debouncedUpdate.flush();
              updateElementMeta({
                className: nextClass,
                htmlString: buildHtmlString(contentForStyle, { className: nextClass })
              });
            }}
          />

          <StyleEditorDialog
            id={`style-${elementId}`}
            value={customStyle}
            hint="Inline CSS (e.g. color: #111; font-size: 18px;)"
            onApply={(nextStyle) => {
              updateElementMeta({
                inlineStyle: nextStyle,
                htmlString: buildHtmlString(contentForStyle, { inlineStyle: nextStyle })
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
                updateElementMeta({
                  htmlId: nextId,
                  htmlString: buildHtmlString(contentForStyle, { htmlId: nextId })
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

  const preview = (
    <div
      className={[
        'rounded-md transition-colors',
        'outline outline-1',
        isOpen ? 'outline-neutral-300' : 'outline-transparent hover:outline-neutral-300'
      ].join(' ')}
    >
      <div
        className={editorClassName}
        data-canvas-text="true"
        dangerouslySetInnerHTML={{
          __html: resolvedHtml
        }}
      />
    </div>
  );

  if (mode === 'panel') {
    return panelContent;
  }

  if (!showSheet) {
    return preview;
  }

  return (
    <Sheet
      open={open}
      onOpenChange={setOpen}
      modal={isMobile}
    >
      <SheetTrigger asChild>{preview}</SheetTrigger>
      <SheetContent
        side="right"
        className={sheetPanelClass}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          textareaRef.current?.focus();
        }}
        onInteractOutside={() => setOpen(false)}
      >
        {panelContent}
      </SheetContent>
    </Sheet>
  );
}
