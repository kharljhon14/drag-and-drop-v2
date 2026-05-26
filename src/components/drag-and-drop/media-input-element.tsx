import { Copy, Trash2 } from 'lucide-react';
import {
  type ChangeEvent,
  type CSSProperties,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react';

import type { DataElement } from '@/const';
import { useGetMediaElements } from '@/hooks/api/media/use-get-media-elements';
import {
  resolveUploadedMediaLabel,
  resolveUploadedMediaUrl,
  useUploadMediaFile
} from '@/hooks/api/media/use-upload-media-file';
import { useParsleyPreview } from '@/hooks/api/render/use-parsley-preview';
import { useCanvasElements } from '@/hooks/drag-and-drop/use-canvas-elements';
import { appToast } from '@/hooks/use-app-toast';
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
import {
  PREVIEW_LOADING_CONTENT_CLASS,
  PREVIEW_LOADING_HEIGHT_CLASS,
  PREVIEW_LOADING_LABEL,
  PREVIEW_LOADING_SPINNER_CLASS,
  PREVIEW_LOADING_WRAPPER_CLASS
} from '@/lib/preview-loading';
import { cn } from '@/lib/utils';
import { buildVideoHtml, resolveVideoSource } from '@/lib/video-url';

import { Button } from '../ui/button';
import { Dialog, DialogContent } from '../ui/dialog';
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
import ClassSelector from './class-selector';
import ConnectContentMenu from './connect-content-menu';
import { MediaLibraryPicker } from './media-library-picker';
import SpacingControls from './spacing-controls';

interface Props {
  elementId: string;
  kind: 'image' | 'video';
  mode?: 'canvas' | 'panel';
}

const buildMediaHtml = (kind: 'image' | 'video', url: string, label: string) =>
  kind === 'image' ? (
    <div className="flex items-center justify-center">
      <img
        src={url}
        alt={label}
        className="max-w-full h-auto"
        loading="lazy"
      />
    </div>
  ) : (
    (() => {
      const resolved = resolveVideoSource(url);
      if (resolved?.kind === 'embed') {
        return (
          <iframe
            src={resolved.src}
            title={label || 'Video preview'}
            className="w-full aspect-video rounded-md pointer-events-none"
            loading="lazy"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
          />
        );
      }

      return (
        <video
          src={resolved?.src ?? url}
          controls
          className="w-full rounded-md"
          preload="metadata"
        />
      );
    })()
  );

const imageExtensions = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'avif']);
const placeholderByKind = {
  image: '/images/images-placeholder.jpg',
  video: '/images/video-placeholder.jpg'
} as const;

const isImageUrl = (url: string) => {
  const match = url.match(/\.([a-z0-9]+)(?:\?|#|$)/i);
  const ext = match?.[1]?.toLowerCase();
  return ext ? imageExtensions.has(ext) : false;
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

const extractMediaUrl = (value: string) => {
  const raw = value.trim();
  if (!raw) return '';
  if (!raw.includes('<')) return raw;

  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(raw, 'text/html');
    const media = doc.querySelector('video, source, iframe, embed');
    const src = media?.getAttribute('src')?.trim() ?? '';
    if (src) return src;
  }

  const srcMatch = raw.match(/<(?:video|source|iframe|embed)[^>]*\ssrc=["']([^"']+)["'][^>]*>/i);
  return srcMatch?.[1]?.trim() ?? raw;
};

export default function MediaInputElement({ elementId, kind, mode = 'canvas' }: Props) {
  const isMobile = useIsMobile();
  const [panelOpen, setPanelOpen] = useState(false);
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [pendingMediaContent, setPendingMediaContent] = useState('');
  const showSheet = mode === 'canvas' && isMobile;
  const isOpen = showSheet ? panelOpen : false;
  const lastManualUrlRef = useRef<string>('');
  const mediaUploadInputRef = useRef<HTMLInputElement | null>(null);
  const setCanvasElements = useCanvasElements((state) => state.setCanvasElements);
  const mediaQuery = useGetMediaElements();
  const uploadMediaMutation = useUploadMediaFile();

  const currentElement = useCanvasElements(
    useCallback((state) => state.canvasElements.find((item) => item.id === elementId), [elementId])
  );

  const currentUrl = currentElement?.obj.content ?? '';
  const customStyle = currentElement?.obj.inlineStyle ?? '';
  const customClassName = currentElement?.obj.className ?? '';
  const bindingSource =
    currentElement?.obj.templateContent ??
    currentElement?.obj.templateHtmlString ??
    currentUrl;
  const persistedManualValue = currentElement?.obj.manualContent ?? '';
  const binding = useMemo(() => parseParsleyBinding(bindingSource), [bindingSource]);
  const isConnected = hasParsleyBinding(bindingSource);
  const bindingTokens = useMemo(() => extractParsleyBindings(bindingSource), [bindingSource]);
  const bindingLabel = binding
    ? bindingTokens.length > 1
      ? `${bindingTokens.length} connected fields`
      : `${binding.model}.${binding.field}${binding.modifier ? `.${binding.modifier}()` : ''}`
    : bindingTokens.length > 1
      ? `${bindingTokens.length} connected fields`
      : 'Dynamic content';
  const inlineStyle = useMemo(() => parseInlineStyle(customStyle), [customStyle]);
  const borderRadiusValue =
    typeof inlineStyle.borderRadius === 'string' ? inlineStyle.borderRadius.replace('px', '') : '';
  const objectFitValue = typeof inlineStyle.objectFit === 'string' ? inlineStyle.objectFit : '';
  const aspectRatioValue =
    typeof inlineStyle.aspectRatio === 'string' ? inlineStyle.aspectRatio : '';
  const alignmentValue = useMemo(() => {
    const marginLeft = inlineStyle.marginLeft;
    const marginRight = inlineStyle.marginRight;
    if (marginLeft === 'auto' && marginRight === 'auto') return 'center';
    if (marginLeft === 'auto') return 'right';
    if (marginRight === 'auto') return 'left';
    return 'default';
  }, [inlineStyle.marginLeft, inlineStyle.marginRight]);
  const options = useMemo(
    () => (kind === 'image' ? (mediaQuery.data?.images ?? []) : (mediaQuery.data?.videos ?? [])),
    [kind, mediaQuery.data]
  );
  const selectedOption = useMemo(
    () => options.find((option) => option.obj.content === currentUrl),
    [options, currentUrl]
  );
  const currentLabel =
    selectedOption?.name ?? currentElement?.name ?? (kind === 'image' ? 'Image' : 'Video');
  const placeholderUrl = currentUrl || placeholderByKind[kind];
  const hasSelection = Boolean(selectedOption);
  const showNoFilesAvailable = !mediaQuery.isLoading && options.length === 0;
  useEffect(() => {
    if (!mediaPickerOpen) {
      setPendingMediaContent(currentUrl);
    }
  }, [currentUrl, mediaPickerOpen]);

  useEffect(() => {
    if (currentUrl && !hasParsley(currentUrl)) {
      lastManualUrlRef.current = currentUrl;
    }
  }, [currentUrl]);

  const liveShouldHydrate = useMemo(() => hasParsley(currentUrl), [currentUrl]);
  const debouncedPreviewUrl = useDebouncedValue(currentUrl, 250);
  const shouldHydrate = useMemo(() => hasParsley(debouncedPreviewUrl), [debouncedPreviewUrl]);
  const parsleyPreview = useParsleyPreview(debouncedPreviewUrl, { enabled: shouldHydrate });
  const resolvedPreview = useMemo(() => {
    if (!liveShouldHydrate || !shouldHydrate) return '';
    if (parsleyPreview.isError) return '';
    if (!parsleyPreview.data && parsleyPreview.isFetching) return '';
    return parsleyPreview.data ?? '';
  }, [
    liveShouldHydrate,
    parsleyPreview.data,
    parsleyPreview.isError,
    parsleyPreview.isFetching,
    shouldHydrate
  ]);
  const connectedUrlValue = useMemo(() => {
    if (!isConnected) return '';
    return extractMediaUrl(resolvedPreview).trim() || currentUrl;
  }, [currentUrl, isConnected, resolvedPreview]);
  const previewIsHtml = useMemo(() => resolvedPreview.trim().startsWith('<'), [resolvedPreview]);

  const renderCurrentMedia = () => {
    if (liveShouldHydrate) {
      if (parsleyPreview.isError) {
        return (
          <div
            className={cn(
              'flex w-full flex-col items-center justify-center gap-2 text-xs text-muted-foreground',
              PREVIEW_LOADING_HEIGHT_CLASS
            )}
          >
            <span className="font-medium">Preview unavailable</span>
          </div>
        );
      }
      if (!shouldHydrate || !resolvedPreview) {
        return (
          <div className={cn(PREVIEW_LOADING_WRAPPER_CLASS, 'w-full')}>
            <span className={PREVIEW_LOADING_CONTENT_CLASS}>
              <span className={PREVIEW_LOADING_SPINNER_CLASS} />
              {PREVIEW_LOADING_LABEL}
            </span>
          </div>
        );
      }
      if (previewIsHtml) {
        return (
          <div
            className="w-full"
            dangerouslySetInnerHTML={{ __html: resolvedPreview }}
          />
        );
      }
      if (kind === 'image') {
        return (
          <div className="flex items-center justify-center">
            <img
              src={resolvedPreview}
              alt={currentLabel}
              className={cn('max-w-full h-auto', customClassName)}
              style={inlineStyle}
            />
          </div>
        );
      }
      const hydratedVideoUrl = extractMediaUrl(resolvedPreview);
      const resolvedVideo = resolveVideoSource(hydratedVideoUrl);
      if (resolvedVideo?.kind === 'embed') {
        return (
          <iframe
            src={resolvedVideo.src}
            title={currentLabel || 'Video preview'}
            className={cn(
              'w-full aspect-video rounded-md',
              mode === 'canvas' && 'pointer-events-none',
              customClassName
            )}
            style={inlineStyle}
            loading="lazy"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
          />
        );
      }
      return (
        <video
          src={resolvedVideo?.src ?? hydratedVideoUrl}
          controls
          className={cn('w-full rounded-md', customClassName)}
          style={inlineStyle}
          preload="metadata"
        />
      );
    }

    if (kind === 'image') {
      const url = hasSelection ? selectedOption!.obj.content : placeholderUrl;
      return (
        <div className="flex items-center justify-center">
          <img
            src={url}
            alt={currentLabel}
            className={cn('max-w-full h-auto', customClassName)}
            style={inlineStyle}
          />
        </div>
      );
    }

    const videoUrl = extractMediaUrl(hasSelection ? selectedOption!.obj.content : currentUrl);
    if (videoUrl && !isImageUrl(videoUrl)) {
      const resolvedVideo = resolveVideoSource(videoUrl);
      if (resolvedVideo?.kind === 'embed') {
        return (
          <iframe
            src={resolvedVideo.src}
            title={currentLabel || 'Video preview'}
            className={cn(
              'w-full aspect-video rounded-md',
              mode === 'canvas' && 'pointer-events-none',
              customClassName
            )}
            style={inlineStyle}
            loading="lazy"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
          />
        );
      }

      return (
        <video
          src={resolvedVideo?.src ?? videoUrl}
          controls
          className={cn('w-full rounded-md', customClassName)}
          style={inlineStyle}
          preload="metadata"
        />
      );
    }

    return (
      <div className="flex items-center justify-center">
        <img
          src={placeholderUrl}
          alt={`${currentLabel} placeholder`}
          className={cn('max-w-full h-auto', customClassName)}
          style={inlineStyle}
        />
      </div>
    );
  };

  const buildMediaHtmlString = (url: string, className?: string, inlineStyleValue?: string) => {
    const classAttr = className ? ` class="${className}"` : '';
    const styleAttr = inlineStyleValue ? ` style="${inlineStyleValue}"` : '';
    return kind === 'image'
      ? `<img src="${url}" alt="" width="100%"${classAttr}${styleAttr} />`
      : buildVideoHtml(extractMediaUrl(url), { className, inlineStyle: inlineStyleValue });
  };

  const applyContentValue = (value: string) => {
    const htmlString = buildMediaHtmlString(value, customClassName, customStyle);
    setCanvasElements((items) =>
      items.map((item) =>
        item.id === elementId
          ? {
              ...item,
              obj: {
                ...item.obj,
                content: value,
                templateContent: value,
                manualContent: hasParsley(value) ? persistedManualValue : value,
                htmlString,
                templateHtmlString: htmlString
              }
            }
          : item
      )
    );
  };

  const handleConnect = (parsley: string) => {
    const nextManualValue = hasParsley(currentUrl)
      ? persistedManualValue || lastManualUrlRef.current || ''
      : currentUrl;
    lastManualUrlRef.current = nextManualValue;
    setCanvasElements((items) =>
      items.map((item) =>
        item.id === elementId
          ? {
              ...item,
              obj: {
                ...item.obj,
                manualContent: nextManualValue
              }
            }
          : item
      )
    );
    applyContentValue(parsley);
  };

  const handleDisconnect = () => {
    const fallback = placeholderByKind[kind];
    const sourceValue =
      currentElement?.obj.templateContent ?? currentElement?.obj.content ?? currentUrl;
    const stripped = stripParsleyBindings(sourceValue).trim();
    const nextValue =
      stripped || persistedManualValue || lastManualUrlRef.current || connectedUrlValue || fallback;
    applyContentValue(nextValue);
  };

  const updateInlineStyleProperty = (key: keyof CSSProperties, value: string) => {
    const nextStyle = { ...inlineStyle } as Record<string, string>;
    if (!value) {
      delete nextStyle[key as string];
    } else {
      nextStyle[key as string] = value;
    }
    const inlineStyleValue = buildInlineStyleString(nextStyle);
    setCanvasElements((items) =>
      items.map((item) =>
        item.id === elementId
          ? {
              ...item,
              obj: {
                ...item.obj,
                inlineStyle: inlineStyleValue,
                htmlString: buildMediaHtmlString(currentUrl, customClassName, inlineStyleValue),
                templateHtmlString: buildMediaHtmlString(
                  currentUrl,
                  customClassName,
                  inlineStyleValue
                )
              }
            }
          : item
      )
    );
  };

  const applyAlignment = (value: string) => {
    const nextStyle = { ...inlineStyle } as Record<string, string>;
    if (value === 'default') {
      delete nextStyle.display;
      delete nextStyle.marginLeft;
      delete nextStyle.marginRight;
    } else {
      nextStyle.display = 'block';
      if (value === 'center') {
        nextStyle.marginLeft = 'auto';
        nextStyle.marginRight = 'auto';
      } else if (value === 'left') {
        nextStyle.marginLeft = '';
        nextStyle.marginRight = 'auto';
      } else if (value === 'right') {
        nextStyle.marginLeft = 'auto';
        nextStyle.marginRight = '';
      }
    }
    const inlineStyleValue = buildInlineStyleString(nextStyle);
    setCanvasElements((items) =>
      items.map((item) =>
        item.id === elementId
          ? {
              ...item,
              obj: {
                ...item.obj,
                inlineStyle: inlineStyleValue,
                htmlString: buildMediaHtmlString(currentUrl, customClassName, inlineStyleValue),
                templateHtmlString: buildMediaHtmlString(
                  currentUrl,
                  customClassName,
                  inlineStyleValue
                )
              }
            }
          : item
      )
    );
  };

  const updateElement = (selected: DataElement) => {
    const url = selected.obj.content;
    const html = buildMediaHtml(kind, url, selected.name);
    const htmlString = buildMediaHtmlString(url, customClassName, customStyle);
    setCanvasElements((items) =>
      items.map((item) =>
        item.id === elementId
          ? {
              ...item,
              obj: {
                ...item.obj,
                content: url,
                templateContent: url,
                html,
                htmlString,
                templateHtmlString: htmlString,
                className: customClassName,
                inlineStyle: customStyle || undefined
              }
            }
          : item
      )
    );
  };

  const handleDuplicate = () => {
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
  };

  const handleDelete = () => {
    setCanvasElements((items) => items.filter((item) => item.id !== elementId));
  };

  const handleUploadMediaFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    try {
      const uploaded = await uploadMediaMutation.mutateAsync({ file });
      const uploadedUrl = resolveUploadedMediaUrl(uploaded);
      if (!uploadedUrl) {
        throw new Error('Upload completed but no media URL was returned.');
      }

      setPendingMediaContent(uploadedUrl);

      appToast.success('Media uploaded', `${resolveUploadedMediaLabel(uploaded)} added to DAM.`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to upload media.';
      appToast.error('Upload failed', message);
    }
  };

  const handleMediaPickerOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setPendingMediaContent(currentUrl);
      setMediaPickerOpen(true);
      return;
    }
    setPendingMediaContent(currentUrl);
    setMediaPickerOpen(false);
  };

  const handleApplyPendingMedia = () => {
    const nextValue = pendingMediaContent.trim();
    if (!nextValue) return;

    const selected = options.find((option) => option.obj.content === nextValue);
    if (selected) {
      updateElement(selected);
    } else {
      applyContentValue(nextValue);
    }

    setMediaPickerOpen(false);
  };

  const panelContent = (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-lg font-semibold text-foreground">
          {kind === 'image' ? 'Select image' : 'Select video'}
        </p>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="text-muted-foreground hover:text-foreground"
            onClick={handleDuplicate}
            aria-label={`Duplicate ${kind}`}
          >
            <Copy className="size-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="text-muted-foreground hover:text-red-500"
            onClick={handleDelete}
            aria-label={`Delete ${kind}`}
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      </div>
      <PropertiesSection title="Content">
        <div className="space-y-4">
          <div className="space-y-2">
            <Label className="text-xs font-semibold">Connect Content</Label>
            <div className="flex items-center justify-between gap-2">
              <ConnectContentMenu
                fieldTypes={kind === 'image' ? ['images', 'image'] : ['video', 'videos']}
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
              <p className="text-xs text-emerald-700">
                Connected value: {connectedUrlValue || bindingLabel}
              </p>
            )}
            {isConnected && (
              <p className="text-xs text-muted-foreground">Disconnect to choose media manually.</p>
            )}
          </div>

          <div className="space-y-2">
            <Label className="text-xs font-semibold">Media</Label>
            <div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setMediaPickerOpen(true)}
                disabled={isConnected}
                className="whitespace-nowrap"
              >
                Choose from Media
              </Button>
            </div>
            {selectedOption?.name && (
              <p className="text-xs text-muted-foreground">Selected: {selectedOption.name}</p>
            )}
            {showNoFilesAvailable && (
              <p className="mt-2 text-xs text-muted-foreground">
                No files in the media library yet. Upload media to get started.
              </p>
            )}
          </div>
        </div>
      </PropertiesSection>

      <PropertiesSection title="Styles">
        <div className="space-y-4">
          <div className="space-y-3 rounded-lg border border-border/70 bg-background/70 p-3">
            <Label className="text-xs font-semibold">Layout & Media</Label>
            <div>
              <Label className="text-xs mb-1 text-muted-foreground">Alignment</Label>
              <Select
                value={alignmentValue}
                onValueChange={(value) => applyAlignment(value)}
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
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs mb-1 text-muted-foreground">Border Radius (px)</Label>
                <Input
                  type="number"
                  value={borderRadiusValue}
                  placeholder="0"
                  min={0}
                  onChange={(event) =>
                    updateInlineStyleProperty(
                      'borderRadius',
                      event.target.value ? `${event.target.value}px` : ''
                    )
                  }
                />
              </div>
              <div>
                <Label className="text-xs mb-1 text-muted-foreground">Aspect Ratio</Label>
                <Input
                  value={aspectRatioValue}
                  placeholder="16/9"
                  onChange={(event) => updateInlineStyleProperty('aspectRatio', event.target.value)}
                />
              </div>
            </div>
            <div>
              <Label className="text-xs mb-1 text-muted-foreground">Object Fit</Label>
              <Select
                value={objectFitValue || 'default'}
                onValueChange={(value) =>
                  updateInlineStyleProperty('objectFit', value === 'default' ? '' : value)
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Default" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="default">Default</SelectItem>
                    <SelectItem value="cover">Cover</SelectItem>
                    <SelectItem value="contain">Contain</SelectItem>
                    <SelectItem value="fill">Fill</SelectItem>
                    <SelectItem value="scale-down">Scale down</SelectItem>
                    <SelectItem value="none">None</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
          </div>
          <SpacingControls
            values={inlineStyle}
            onChange={(key, value) => updateInlineStyleProperty(key, value)}
          />
        </div>
      </PropertiesSection>

      <PropertiesSection title="Advanced styles">
        <div className="space-y-3">
          <ClassSelector
            id={`classes-${elementId}`}
            value={customClassName}
            onChange={(value) => {
              setCanvasElements((items) =>
                items.map((item) =>
                  item.id === elementId
                    ? {
                        ...item,
                        obj: {
                          ...item.obj,
                          className: value,
                          htmlString: buildMediaHtmlString(currentUrl, value, customStyle),
                          templateHtmlString: buildMediaHtmlString(currentUrl, value, customStyle)
                        }
                      }
                    : item
                )
              );
            }}
          />
          <StyleEditorDialog
            id={`style-${elementId}`}
            value={customStyle}
            hint="Inline CSS (e.g. border-radius: 12px; max-width: 80%;)"
            onApply={(nextStyle) => {
              setCanvasElements((items) =>
                items.map((item) =>
                  item.id === elementId
                    ? {
                        ...item,
                        obj: {
                          ...item.obj,
                          inlineStyle: nextStyle,
                          htmlString: buildMediaHtmlString(currentUrl, customClassName, nextStyle),
                          templateHtmlString: buildMediaHtmlString(
                            currentUrl,
                            customClassName,
                            nextStyle
                          )
                        }
                      }
                    : item
                )
              );
            }}
          />
        </div>
      </PropertiesSection>
    </div>
  );

  const mediaLibraryContent = (
    <MediaLibraryPicker
      kind={kind}
      options={options}
      selectedValue={pendingMediaContent}
      isLoading={mediaQuery.isLoading}
      isError={mediaQuery.isError}
      uploadPending={uploadMediaMutation.isPending}
      open={mediaPickerOpen}
      onSelectedValueChange={setPendingMediaContent}
      onUploadClick={() => mediaUploadInputRef.current?.click()}
      onApply={handleApplyPendingMedia}
      onClose={() => handleMediaPickerOpenChange(false)}
    />
  );

  const preview = (
    <div
      className={[
        'rounded-md transition-colors',
        'outline outline-1',
        isOpen ? 'outline-neutral-300' : 'outline-transparent hover:outline-neutral-300'
      ].join(' ')}
    >
      {renderCurrentMedia()}
    </div>
  );

  if (mode === 'panel') {
    return (
      <>
        <input
          ref={mediaUploadInputRef}
          type="file"
          accept={kind === 'image' ? 'image/*' : 'video/*'}
          className="hidden"
          onChange={handleUploadMediaFile}
        />
        {panelContent}
        <Dialog
          open={mediaPickerOpen}
          onOpenChange={handleMediaPickerOpenChange}
        >
          <DialogContent
            className="max-w-3xl sm:max-w-3xl max-h-[85vh] overflow-hidden p-0"
            showCloseButton={false}
          >
            {mediaLibraryContent}
          </DialogContent>
        </Dialog>
      </>
    );
  }

  if (!showSheet) {
    return preview;
  }

  return (
    <Sheet
      open={panelOpen}
      onOpenChange={(nextOpen) => {
        setPanelOpen(nextOpen);
      }}
      modal={isMobile}
    >
      <input
        ref={mediaUploadInputRef}
        type="file"
        accept={kind === 'image' ? 'image/*' : 'video/*'}
        className="hidden"
        onChange={handleUploadMediaFile}
      />
      <SheetTrigger asChild>{preview}</SheetTrigger>
      <SheetContent
        side="right"
        className={sheetPanelClass}
      >
        {panelContent}
        <Dialog
          open={mediaPickerOpen}
          onOpenChange={handleMediaPickerOpenChange}
        >
          <DialogContent
            className="max-w-3xl sm:max-w-3xl max-h-[85vh] overflow-hidden p-0"
            showCloseButton={false}
          >
            {mediaLibraryContent}
          </DialogContent>
        </Dialog>
      </SheetContent>
    </Sheet>
  );
}
