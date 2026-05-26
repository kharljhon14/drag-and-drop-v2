import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { useQueryClient } from '@tanstack/react-query';
import {
  Columns2,
  Eye,
  Heading,
  Image,
  Loader2,
  SquareCode,
  TextAlignStart,
  Video
} from 'lucide-react';
import { createElement, Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import agent from '@/api/agent';
import { type DataElement, PREVIEW_LOCK_PASSWORD_KEY } from '@/const';
import { useCurrentInstance } from '@/hooks/api/accounts/use-current-instance';
import { useCurrentItem } from '@/hooks/api/items/use-current-item';
import { useCurrentModel } from '@/hooks/api/models/use-current-model';
import { fetchPvlFile } from '@/hooks/api/render/use-get-pvl-file';
import { usePagePreviewUrl } from '@/hooks/api/render/use-page-preview-url';
import { usePreviewKey } from '@/hooks/api/settings/use-get-preview-key';
import { useGetSettings } from '@/hooks/api/settings/use-get-settings';
import { useGetViews } from '@/hooks/api/views/use-get-views';
import { useMatchingViews } from '@/hooks/api/views/use-matching-views';
import { useIsSavingViews } from '@/hooks/api/views/use-save-views';
import { useViewVersions } from '@/hooks/api/views/use-view-versions';
import { useActiveDragElement } from '@/hooks/drag-and-drop/use-active-drag-element';
import { useCanvasElements } from '@/hooks/drag-and-drop/use-canvas-elements';
import { useCanvasLoading } from '@/hooks/drag-and-drop/use-canvas-loading';
import { useDropIndicator } from '@/hooks/drag-and-drop/use-drop-indicator';
import { useSelectedElement } from '@/hooks/drag-and-drop/use-selected-element';
import { useTemplateLayoutAction } from '@/hooks/drag-and-drop/use-template-layout-action';
import { appToast } from '@/hooks/use-app-toast';
import { usePreviewMode } from '@/hooks/use-preview-mode';
import { CANVAS_VIEWPORT_WIDTHS, useToggleCanvasScreen } from '@/hooks/use-toggle-canvas-screen';
import { useToggleSideMenu } from '@/hooks/use-toggle-side-menu';
import { buildBlockHtml, buildBlockParsley, parseBlockParsley } from '@/lib/block-variants';
import { buildColumnKey } from '@/lib/columns';
import { extractHeadingTag, hasParsley } from '@/lib/content-html';
import { shouldIgnoreDragStart } from '@/lib/drag-and-drop';
import { buildEditorViewPath, matchesEditorViewPath } from '@/lib/editor-view-target';
import { buildHtmlFromLayoutTree, buildLayoutTreeFromCanvas } from '@/lib/layout-serializer';
import { getScopeForModelZuid } from '@/lib/property-models';
import {
  buildTemplateFilePath,
  canTemplateEntryBeUsedForModel,
  canTemplateEntryBeUsedForScope,
  getStoredTemplateBasePath,
  getTemplateMetaEntries,
  getTemplateZuidFromBasePath,
  parseStoredPropertySelection,
  type TemplateMeta
} from '@/lib/pvl-templates';
import { cn, safeJsonParse } from '@/lib/utils';
import { fetchViewVersions } from '@/lib/view-versions';
import type {
  ColumnSlotNode,
  ContentNode,
  DesignColumnsNode,
  DesignNode,
  LayoutDefinition,
  LayoutNode,
  LayoutTree
} from '@/types/layout';
import type { ViewFilesResponse } from '@/types/view';

import { CanvasElement } from '../drag-and-drop/canvas-element';
import { ColumnElement } from '../drag-and-drop/column-element';
import { DropIndicatorLine } from '../drag-and-drop/drop-indicator-line';
import { DroppableElement } from '../drag-and-drop/droppable-element';
import { Button } from '../ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '../ui/dialog';
import { CanvasHeadTags } from './canvas-head-tags';

const parseMediaFromHtml = (html?: string) => {
  if (!html) return null;

  if (typeof window !== 'undefined' && 'DOMParser' in window) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const img = doc.querySelector('img');
    if (img?.getAttribute('src')) {
      return { type: 'image' as const, src: img.getAttribute('src') ?? '', html: img.outerHTML };
    }

    const video = doc.querySelector('video');
    const videoSrc =
      video?.getAttribute('src') ?? video?.querySelector('source')?.getAttribute('src');
    if (videoSrc) {
      return { type: 'video' as const, src: videoSrc, html: video?.outerHTML ?? html };
    }

    const embed = doc.querySelector('iframe, embed, script');
    if (embed) {
      return { type: 'embed' as const, src: undefined, html: embed.outerHTML || html };
    }
  }

  const imgMatch = html.match(/<img[^>]*\ssrc=["']([^"']+)["'][^>]*>/i);
  if (imgMatch?.[1]) return { type: 'image' as const, src: imgMatch[1], html: imgMatch[0] };

  const videoMatch = html.match(/<video[^>]*\ssrc=["']([^"']+)["'][^>]*>/i);
  if (videoMatch?.[1]) return { type: 'video' as const, src: videoMatch[1], html: videoMatch[0] };

  const sourceMatch = html.match(/<source[^>]*\ssrc=["']([^"']+)["'][^>]*>/i);
  if (sourceMatch?.[1]) return { type: 'video' as const, src: sourceMatch[1], html };

  const embedMatch = html.match(/<(iframe|embed|script)[^>]*>/i);
  if (embedMatch) return { type: 'embed' as const, src: undefined, html };

  return null;
};

const hasThisBinding = (value?: string) => Boolean(value && /\{\{\s*this\.[^}]+\}\}/.test(value));

const replaceThisBindings = (html: string, content: string) =>
  html.replace(/\{\{\s*this\.[^}]+\}\}/g, content);

const resolveHtmlString = (html?: string, content?: string) => {
  if (!html) return html;
  if (!hasThisBinding(html)) return html;
  if (!content || hasThisBinding(content)) return html;
  return replaceThisBindings(html, content);
};

const MEDIA_ZUID_KEYS = [
  'imageZUID',
  'imageZuid',
  'image_zuid',
  'mediaZUID',
  'mediaZuid',
  'media_zuid',
  'assetZUID',
  'assetZuid',
  'asset_zuid',
  'fileZUID',
  'fileZuid',
  'file_zuid',
  'zuid',
  'ZUID'
];

const ZUID_PATTERN = /^\d+-[a-z0-9]+(?:-[a-z0-9]+)*$/i;

const isLikelyZuid = (value?: string) => Boolean(value && ZUID_PATTERN.test(value.trim()));

const extractDataZuidFromHtml = (html?: string) => {
  if (!html) return undefined;
  const match = html.match(/\sdata-(?:image-|media-|asset-|file-)?zuid=["']([^"']+)["']/i);
  const candidate = match?.[1]?.trim();
  return isLikelyZuid(candidate) ? candidate : undefined;
};

const readNodeString = (node: ContentNode, key: string) => {
  const value = (node as unknown as Record<string, unknown>)[key];
  return typeof value === 'string' ? value.trim() : '';
};

const extractMediaZuidFromNode = (node: ContentNode, templateNode?: ContentNode) => {
  const candidates = [
    ...(templateNode ? MEDIA_ZUID_KEYS.map((key) => readNodeString(templateNode, key)) : []),
    ...MEDIA_ZUID_KEYS.map((key) => readNodeString(node, key)),
    templateNode?.content?.trim() ?? '',
    node.content?.trim() ?? '',
    extractDataZuidFromHtml(templateNode?.html) ?? '',
    extractDataZuidFromHtml(node.html) ?? ''
  ].filter(Boolean);

  return candidates.find((value) => isLikelyZuid(value));
};

const parseHtmlInfo = (html?: string) => {
  if (!html) {
    return { tag: null as string | null, className: '', text: '', src: '', id: '' };
  }

  if (typeof window !== 'undefined' && 'DOMParser' in window) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const el = doc.body.firstElementChild as HTMLElement | null;
    const tag = el?.tagName.toLowerCase() ?? null;
    const className = el?.getAttribute('class') ?? '';
    const text = (el?.textContent ?? doc.body.textContent ?? '').trim();
    const src = el?.getAttribute('src') ?? '';
    const id = el?.getAttribute('id') ?? '';
    return { tag, className, text, src, id };
  }

  const tagMatch = html.match(/<([a-zA-Z0-9-]+)/);
  const classMatch = html.match(/\sclass=["']([^"']+)["']/i);
  const textMatch = html.match(/>([^<]*)</);
  const srcMatch = html.match(/\ssrc=["']([^"']+)["']/i);
  const idMatch = html.match(/\sid=["']([^"']+)["']/i);
  return {
    tag: tagMatch?.[1]?.toLowerCase() ?? null,
    className: classMatch?.[1] ?? '',
    text: textMatch?.[1]?.trim() ?? '',
    src: srcMatch?.[1] ?? '',
    id: idMatch?.[1] ?? ''
  };
};

const extractInlineStyle = (html?: string) => {
  if (!html) return '';
  const match = html.match(/\sstyle=["']([^"']*)["']/i);
  return match?.[1] ?? '';
};

const extractHtmlId = (html?: string) => {
  if (!html) return '';
  const match = html.match(/\sid=["']([^"']*)["']/i);
  return match?.[1] ?? '';
};

const toKebabCase = (value: string) => value.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`);

const stylesToInline = (styles?: Record<string, string | number>) => {
  if (!styles) return '';
  const entries = Object.entries(styles).filter(
    ([, value]) => value !== undefined && value !== null && String(value).trim().length > 0
  );
  if (entries.length === 0) return '';

  return entries
    .map(([key, value]) => {
      const cssKey = key.startsWith('--') ? key : toKebabCase(key);
      return `${cssKey}: ${String(value).trim()}`;
    })
    .join('; ');
};

const normalizeClasses = (value?: string) => {
  if (!value) return '';
  const tokens = value
    .split(/[\s,]+/)
    .map((token) => token.trim())
    .filter(Boolean);
  return Array.from(new Set(tokens)).join(' ');
};

const buildColumnSettings = (
  columns: DesignColumnsNode['columns'] | undefined,
  slotEntries: Array<[string, ColumnSlotNode]>
) => {
  const columnCount = columns?.length ?? slotEntries.length;
  if (columnCount === 0) return undefined;

  return Array.from({ length: columnCount }, (_, index) => {
    const slot = slotEntries[index]?.[1];
    const baseClasses = normalizeClasses(columns?.[index]?.classes ?? '');
    const slotClasses = normalizeClasses(slot?.classes ?? '');
    const classes = normalizeClasses(`${baseClasses} ${slotClasses}`);
    const inlineStyle =
      extractInlineStyle(slot?.html) || extractInlineStyle(columns?.[index]?.html) || '';
    const htmlId = extractHtmlId(slot?.html) || extractHtmlId(columns?.[index]?.html) || '';

    return {
      classes,
      inlineStyle,
      htmlId
    };
  });
};

type LayoutChildNode = LayoutNode | ContentNode | DesignColumnsNode | DesignNode | ColumnSlotNode;

const collectTemplateNodes = (layout?: LayoutTree) => {
  const map = new Map<string, ContentNode>();
  if (!layout) return map;

  const store = (key: string | undefined, node: ContentNode) => {
    if (!key) return;
    if (!map.has(key)) map.set(key, node);
  };

  const walk = (node: LayoutChildNode, key?: string) => {
    if ('primarytype' in node && node.primarytype === 'content') {
      store(key, node);
      store(node.fullName, node);
    }

    if ('children' in node && node.children) {
      Object.entries(node.children).forEach(([childKey, child]) => {
        walk(child as LayoutChildNode, childKey);
      });
    }
  };

  Object.entries(layout).forEach(([key, node]) => walk(node, key));

  return map;
};

const resolveTemplateNode = (
  templateMap: Map<string, ContentNode> | undefined,
  key: string,
  node: ContentNode
) => {
  if (!templateMap) return undefined;
  return templateMap.get(key) ?? templateMap.get(node.fullName);
};

const toContentElement = (
  key: string,
  node: ContentNode,
  parentColumnId: string,
  templateNode?: ContentNode,
  options?: { preferLatestBlockVariant?: boolean }
): DataElement => {
  const media = parseMediaFromHtml(node.html);
  const htmlInfo = parseHtmlInfo(node.html);
  const contentFromHtml = htmlInfo.text;
  const inlineStyleFromHtml = extractInlineStyle(node.html);
  const inlineStyle = inlineStyleFromHtml || stylesToInline(node.styles);
  const className = node.classes ?? (htmlInfo.className || undefined);
  const htmlId = htmlInfo.id || undefined;
  const resolvedHtmlString = resolveHtmlString(node.html, node.content);
  const templateHtmlString = templateNode?.html ?? node.html;
  const templateContentFromHtml =
    templateNode?.content === undefined && templateHtmlString && templateHtmlString !== node.html
      ? parseHtmlInfo(templateHtmlString).text
      : undefined;
  const templateContent = templateNode?.content ?? templateContentFromHtml ?? node.content ?? '';
  const templateHasParsley = hasParsley(templateContent) || hasParsley(templateHtmlString ?? '');
  const displayHtmlString = hasParsley(templateHtmlString ?? '')
    ? templateHtmlString
    : resolvedHtmlString;
  const contentOverride = templateNode?.contentOverride ?? node.contentOverride;
  const blockFieldsReadOnly =
    templateNode?.blockFieldsReadOnly ?? node.blockFieldsReadOnly ?? false;
  const mediaZuid = extractMediaZuidFromNode(node, templateNode);

  const isExplicitImage = node.type === 'image' || node.type === 'images';
  const isExplicitVideo = node.type === 'video';
  const isExplicitEmbed = node.type === 'embed';
  const isExplicitBlock = node.type === 'block';
  const htmlElementHint = String(node.htmlElement ?? htmlInfo.tag ?? '').toLowerCase();
  const hasEmbedTag = /<(iframe|embed|script)\b/i.test(node.html ?? '');
  const hasVideoTag = /<(video|source)\b/i.test(node.html ?? '');
  const hasImageTag = /<img\b/i.test(node.html ?? '');
  const isEmbedHint = ['iframe', 'embed', 'script'].includes(htmlElementHint) || hasEmbedTag;
  const isVideoHint = ['video', 'source'].includes(htmlElementHint) || hasVideoTag;
  const isImageHint = ['img', 'image'].includes(htmlElementHint) || hasImageTag;

  const shouldTreatAsEmbed =
    isExplicitEmbed || (!isExplicitImage && !isExplicitVideo && !isExplicitBlock && isEmbedHint);
  const shouldTreatAsVideo =
    isExplicitVideo || (!isExplicitImage && !isExplicitEmbed && !isExplicitBlock && isVideoHint);

  if (shouldTreatAsEmbed) {
    return {
      id: key,
      name: node.name,
      type: 'embed',
      primarytype: 'content',
      icon: <SquareCode />,
      parentColumnId,
      obj: {
        description: node.description ?? '',
        draggable: node.draggable ?? true,
        html: (
          <div
            className="contents"
            dangerouslySetInnerHTML={{ __html: media?.html ?? node.html ?? '' }}
          />
        ),
        htmlString: displayHtmlString,
        templateHtmlString,
        name: node.name,
        type: 'content',
        content: templateHasParsley ? templateContent : (node.content ?? ''),
        templateContent,
        manualContent:
          node.manualContent ?? (templateHasParsley ? undefined : (node.content ?? '')),
        className,
        inlineStyle: inlineStyle || undefined,
        htmlId,
        contentOverride
      }
    };
  }

  if (shouldTreatAsVideo) {
    const content = templateHasParsley
      ? templateContent
      : (mediaZuid ?? node.content ?? media?.src ?? htmlInfo.src ?? '');
    return {
      id: key,
      name: node.name,
      type: 'video',
      primarytype: 'content',
      icon: <Video />,
      parentColumnId,
      obj: {
        description: node.description ?? '',
        draggable: node.draggable ?? true,
        html: (
          <div className="flex items-center justify-center">
            <img
              src="/images/video-placeholder.jpg"
              alt={node.name}
            />
          </div>
        ),
        htmlString: displayHtmlString,
        templateHtmlString,
        name: node.name,
        type: 'content',
        content,
        templateContent,
        manualContent: node.manualContent ?? (templateHasParsley ? undefined : content),
        className,
        inlineStyle: inlineStyle || undefined,
        htmlId,
        contentOverride
      }
    };
  }

  if (
    !isExplicitBlock &&
    (isExplicitImage ||
      isImageHint ||
      media?.type === 'image' ||
      node.type === 'image' ||
      node.type === 'images')
  ) {
    const content = templateHasParsley
      ? templateContent
      : (mediaZuid ?? node.content ?? media?.src ?? htmlInfo.src ?? '');
    return {
      id: key,
      name: node.name,
      type: 'image',
      primarytype: 'content',
      icon: <Image />,
      parentColumnId,
      obj: {
        description: node.description ?? '',
        draggable: node.draggable ?? true,
        html: (
          <div className="flex items-center justify-center">
            <img
              src={content || '/images/images-placeholder.jpg'}
              alt={node.name}
            />
          </div>
        ),
        htmlString: displayHtmlString,
        templateHtmlString,
        name: node.name,
        type: 'content',
        content,
        templateContent,
        manualContent: node.manualContent ?? (templateHasParsley ? undefined : content),
        className,
        inlineStyle: inlineStyle || undefined,
        htmlId,
        contentOverride
      }
    };
  }

  if (!isExplicitBlock && (media?.type === 'video' || node.type === 'video')) {
    const content = templateHasParsley
      ? templateContent
      : (mediaZuid ?? node.content ?? media?.src ?? htmlInfo.src ?? '');
    return {
      id: key,
      name: node.name,
      type: 'video',
      primarytype: 'content',
      icon: <Video />,
      parentColumnId,
      obj: {
        description: node.description ?? '',
        draggable: node.draggable ?? true,
        html: (
          <div className="flex items-center justify-center">
            <img
              src="/images/video-placeholder.jpg"
              alt={node.name}
            />
          </div>
        ),
        htmlString: displayHtmlString,
        templateHtmlString,
        name: node.name,
        type: 'content',
        content,
        templateContent,
        manualContent: node.manualContent ?? (templateHasParsley ? undefined : content),
        className,
        inlineStyle: inlineStyle || undefined,
        htmlId,
        contentOverride
      }
    };
  }

  if (!isExplicitBlock && (media?.type === 'embed' || node.type === 'embed')) {
    return {
      id: key,
      name: node.name,
      type: 'embed',
      primarytype: 'content',
      icon: <SquareCode />,
      parentColumnId,
      obj: {
        description: node.description ?? '',
        draggable: node.draggable ?? true,
        html: (
          <div
            className="contents"
            dangerouslySetInnerHTML={{ __html: media?.html ?? node.html ?? '' }}
          />
        ),
        htmlString: displayHtmlString,
        templateHtmlString,
        name: node.name,
        type: 'content',
        content: templateHasParsley ? templateContent : (node.content ?? ''),
        templateContent,
        manualContent:
          node.manualContent ?? (templateHasParsley ? undefined : (node.content ?? '')),
        className,
        inlineStyle: inlineStyle || undefined,
        htmlId,
        contentOverride
      }
    };
  }

  const hasHandlebars = hasThisBinding(node.content) || hasThisBinding(node.html);

  const normalizedType = (() => {
    if (['wysiwyg_basic', 'wysiwyg_advanced', 'article_writer', 'rich'].includes(node.type)) {
      return 'wysiwyg_basic';
    }
    if (node.type === 'text') return 'text';
    if (node.type === 'textarea') return 'textarea';
    if (htmlInfo.className.includes('pvlRichtext')) return 'wysiwyg_basic';
    if (htmlInfo.className.includes('pvlHeader')) return 'text';
    if (htmlInfo.tag && /^h[1-6]$/.test(htmlInfo.tag)) return 'text';
    if (htmlInfo.tag === 'p' || htmlInfo.tag === 'div') return 'textarea';
    return 'block';
  })();

  const normalizedWithHandlebars = (() => {
    if (normalizedType !== 'block') return normalizedType;
    if (!hasHandlebars) return normalizedType;

    const tagHint = node.htmlElement?.toLowerCase() ?? htmlInfo.tag;
    if (tagHint && /^h[1-6]$/.test(tagHint)) return 'text';
    return 'textarea';
  })();

  if (normalizedWithHandlebars === 'block' || (node.type === 'block' && !hasHandlebars)) {
    const htmlString = displayHtmlString ?? '';
    const blockSources = [templateContent, templateHtmlString, node.content, node.html, htmlString];
    const parsedBlock = blockSources
      .map((value) => parseBlockParsley(value))
      .find((result) => result.blockName || result.variantZuid);
    const blockInfo = parsedBlock ?? { blockName: '', variantZuid: '', variantVersion: null };
    const normalizedVariantVersion = options?.preferLatestBlockVariant
      ? null
      : blockInfo.variantVersion;
    const hasBlockReference = Boolean(blockInfo.blockName);
    const modelZuid = node.model;
    const normalizedParsley = hasBlockReference
      ? buildBlockParsley(
          blockInfo.blockName,
          blockInfo.variantZuid || undefined,
          normalizedVariantVersion
        )
      : templateHasParsley
        ? templateContent
        : (node.content ?? htmlString);
    const normalizedHtml = hasBlockReference ? buildBlockHtml(normalizedParsley) : htmlString;
    const content = normalizedParsley;
    const normalizedTemplateContent = hasBlockReference ? normalizedParsley : templateContent;
    const normalizedTemplateHtml = hasBlockReference ? normalizedHtml : templateHtmlString;
    return {
      id: key,
      name: node.name,
      type: 'block',
      primarytype: 'content',
      icon: <SquareCode />,
      parentColumnId,
      obj: {
        description: node.description ?? '',
        draggable: node.draggable ?? true,
        html: (
          <div
            className="contents"
            dangerouslySetInnerHTML={{ __html: normalizedHtml }}
          />
        ),
        htmlString: normalizedHtml,
        templateHtmlString: normalizedTemplateHtml,
        name: node.name,
        type: 'content',
        content,
        templateContent: normalizedTemplateContent,
        manualContent:
          node.manualContent ?? (!templateHasParsley ? (node.content ?? htmlString) : undefined),
        modelZuid: modelZuid || undefined,
        blockName: blockInfo.blockName || undefined,
        blockVariantZuid: blockInfo.variantZuid || undefined,
        blockVariantVersion: normalizedVariantVersion ?? undefined,
        blockFieldsReadOnly: blockFieldsReadOnly || undefined,
        className,
        inlineStyle: inlineStyle || undefined,
        htmlId,
        contentOverride
      }
    };
  }

  const content = templateHasParsley
    ? templateContent
    : node.content && node.content.trim().length > 0
      ? node.content
      : contentFromHtml;
  const icon =
    normalizedWithHandlebars === 'text' ? (
      <Heading />
    ) : normalizedWithHandlebars === 'textarea' ? (
      <TextAlignStart />
    ) : (
      <SquareCode />
    );
  const fallbackHeadingTag =
    (extractHeadingTag(templateHtmlString) as `h${1 | 2 | 3 | 4 | 5 | 6}` | null) ??
    (extractHeadingTag(displayHtmlString) as `h${1 | 2 | 3 | 4 | 5 | 6}` | null);
  const headingTag = /^h[1-6]$/.test(htmlElementHint)
    ? htmlElementHint
    : /^h[1-6]$/.test(htmlInfo.tag ?? '')
      ? (htmlInfo.tag as `h${1 | 2 | 3 | 4 | 5 | 6}`)
      : (fallbackHeadingTag ?? 'h1');
  const html =
    normalizedWithHandlebars === 'wysiwyg_basic' ? (
      <div>{content}</div>
    ) : normalizedWithHandlebars === 'text' ? (
      createElement(headingTag, null, content)
    ) : (
      <p>{content}</p>
    );

  return {
    id: key,
    name: node.name,
    type: normalizedWithHandlebars,
    primarytype: 'content',
    icon,
    parentColumnId,
    obj: {
      description: node.description ?? '',
      draggable: node.draggable ?? true,
      html,
      htmlString: displayHtmlString,
      templateHtmlString,
      name: node.name,
      type: node.type,
      content,
      templateContent,
      manualContent: node.manualContent ?? (templateHasParsley ? undefined : content),
      className,
      inlineStyle: inlineStyle || undefined,
      htmlId,
      contentOverride
    }
  };
};

const toColumnsElement = (
  key: string,
  node: DesignColumnsNode,
  parentColumnId: string,
  columnKeys?: string[],
  columnSettings?: DataElement['columnSettings']
): DataElement => {
  const previewHtml = node.preview ?? node.html ?? '';
  const htmlInfo = parseHtmlInfo(node.html);
  const inlineStyle = extractInlineStyle(node.html);
  const normalizedClasses = normalizeClasses(node.classes ?? '');
  const layout: LayoutDefinition = {
    uid: node.uid,
    name: node.name,
    type: 'columns',
    classes: normalizedClasses,
    html: node.html,
    preview: node.preview ?? '',
    columns: node.columns
  };

  return {
    id: key,
    name: node.name,
    type: 'columns',
    primarytype: 'design',
    icon: <Columns2 />,
    parentColumnId,
    instanceKey: key,
    layoutUid: node.uid,
    layoutColumns: node.columns,
    preview: previewHtml,
    classes: normalizedClasses || undefined,
    columnSettings,
    obj: {
      description: '',
      draggable: true,
      html: (
        <ColumnElement
          layout={layout}
          instanceKey={key}
          columnKeys={columnKeys}
          elementId={key}
        />
      ),
      htmlString: previewHtml,
      inlineStyle,
      className: normalizedClasses || undefined,
      htmlId: htmlInfo.id || undefined,
      name: node.name,
      type: 'columns',
      content: ''
    }
  };
};

const toDesignElement = (key: string, node: DesignNode, parentColumnId: string): DataElement => {
  const htmlInfo = parseHtmlInfo(node.html);
  const inlineStyle = extractInlineStyle(node.html);
  const normalizedClasses = normalizeClasses(node.classes ?? '');
  const previewHtml = node.preview ?? node.html ?? '';
  const htmlString = node.html ?? '';

  return {
    id: key,
    name: node.name,
    type: 'design',
    primarytype: 'design',
    icon: <Eye />,
    parentColumnId,
    layoutUid: node.uid,
    preview: previewHtml,
    classes: normalizedClasses || undefined,
    obj: {
      description: '',
      draggable: true,
      html: (
        <div
          className={cn('contents', normalizedClasses)}
          dangerouslySetInnerHTML={{ __html: htmlString }}
        />
      ),
      htmlString,
      templateHtmlString: htmlString,
      inlineStyle,
      className: normalizedClasses || undefined,
      htmlId: htmlInfo.id || undefined,
      name: node.name,
      type: 'design',
      content: htmlString
    }
  };
};

const addLayoutChildren = (
  children: Record<string, ContentNode | DesignColumnsNode | DesignNode | ColumnSlotNode>,
  parentColumnId: string,
  items: DataElement[],
  templateMap?: Map<string, ContentNode>,
  options?: { preferLatestBlockVariant?: boolean }
) => {
  for (const [key, child] of Object.entries(children)) {
    if (!('primarytype' in child)) {
      continue;
    }

    if (child.primarytype === 'content') {
      const templateNode = resolveTemplateNode(templateMap, key, child);
      items.push(toContentElement(key, child, parentColumnId, templateNode, options));
      continue;
    }

    if (child.primarytype === 'design' && child.type === 'columns') {
      const slotEntries = child.children ? Object.entries(child.children) : [];
      const columnKeys = slotEntries.map(([slotKey, slot], index) =>
        slotKey.startsWith(`${key}-`) ? slotKey : buildColumnKey(key, slot.width, child.name, index)
      );
      const columnSettings = buildColumnSettings(
        child.columns,
        slotEntries as Array<[string, ColumnSlotNode]>
      );
      const columnsElement = toColumnsElement(
        key,
        child,
        parentColumnId,
        columnKeys,
        columnSettings
      );
      items.push(columnsElement);

      slotEntries.forEach(([slotKey, slot], index) => {
        if (!slot.children) return;
        const normalizedKey = slotKey.startsWith(`${key}-`)
          ? slotKey
          : buildColumnKey(key, slot.width, child.name, index);
        addLayoutChildren(slot.children, normalizedKey, items, templateMap, options);
      });
      continue;
    }

    if (child.primarytype === 'design' && child.type === 'design') {
      items.push(toDesignElement(key, child, parentColumnId));
      continue;
    }
  }
};

const buildCanvasElementsFromLayout = (
  layout: LayoutTree,
  templateMap?: Map<string, ContentNode>,
  options?: { preferLatestBlockVariant?: boolean }
) => {
  const rootKey = Object.keys(layout)[0];
  if (!rootKey) return [];

  const rootNode = layout[rootKey];
  const items: DataElement[] = [];

  if (rootNode.children) {
    addLayoutChildren(rootNode.children, 'canvas', items, templateMap, options);
  }

  return items;
};

const resolveTemplateFromViews = (
  views: ViewFilesResponse['data'],
  templateBasePath: string
): {
  jsonView: ViewFilesResponse['data'][number];
  zhtmlView?: ViewFilesResponse['data'][number] | null;
  meta?: TemplateMeta;
} | null => {
  const jsonPath = buildTemplateFilePath(templateBasePath, 'json');
  const zhtmlPath = buildTemplateFilePath(templateBasePath, 'zhtml');

  const jsonView = views.find((view) => view.fileName === jsonPath);
  if (!jsonView?.code) return null;

  const zhtmlView = views.find((view) => view.fileName === zhtmlPath);
  const templateZuid = getTemplateZuidFromBasePath(templateBasePath);
  const meta = templateZuid
    ? getTemplateMetaEntries(views).find((entry) => entry.zuid === templateZuid)
    : undefined;

  return {
    jsonView,
    zhtmlView,
    meta
  };
};

export default function Canvas() {
  const { isOpen } = useToggleSideMenu();
  const { canvasSize } = useToggleCanvasScreen();
  const { activeElement } = useActiveDragElement();
  const isDragging = Boolean(activeElement);
  const { indicator } = useDropIndicator();
  const rootIndicatorIndex = indicator?.containerId === 'canvas' ? indicator.index : null;
  const showRootIndicator = isDragging && rootIndicatorIndex !== null;
  const { isPreviewing } = usePreviewMode();
  const previewUrl = usePagePreviewUrl();
  const isSavingViews = useIsSavingViews();
  const [isViewLoading, setIsViewLoading] = useState(false);
  const [isApplyingTemplate, setIsApplyingTemplate] = useState(false);
  const [templateConfirmBasePath, setTemplateConfirmBasePath] = useState('');
  const [isTemplateConfirmOpen, setIsTemplateConfirmOpen] = useState(false);
  const { currentInstance } = useCurrentInstance();
  const { currentModel } = useCurrentModel();
  const queryClient = useQueryClient();
  const { canvasElements, setCanvasElements } = useCanvasElements();
  const setSelectedElementId = useSelectedElement((state) => state.setSelectedElementId);
  const setCanvasLoading = useCanvasLoading((state) => state.setCanvasLoading);
  const { setApplyTemplate, setIsApplying } = useTemplateLayoutAction();

  const viewsQuery = useGetViews();
  const { currentItem } = useCurrentItem();
  const lastLoadedViewRef = useRef<string | null>(null);
  const lastVersionTokenRef = useRef<string | null>(null);
  const previousTemplateZuidRef = useRef<string | null>(null);
  const creatingViewRef = useRef(new Set<string>());
  const { currentVersion, setVersion, clearVersion, setIsPublished } = useViewVersions();

  useEffect(() => {
    if (currentItem?.kind !== 'template' || !currentItem?.zuid) {
      previousTemplateZuidRef.current = null;
      return;
    }
    if (previousTemplateZuidRef.current === currentItem.zuid) return;

    previousTemplateZuidRef.current = currentItem.zuid;
    setSelectedElementId(undefined);
    setCanvasElements([], { markDirty: false });
    setIsViewLoading(true);
    lastLoadedViewRef.current = null;
    lastVersionTokenRef.current = null;
  }, [currentItem?.kind, currentItem?.zuid, setCanvasElements, setSelectedElementId]);

  // Get the view files
  const matchedViews = useMemo(() => {
    if (!viewsQuery.isSuccess || !currentItem?.zuid) return undefined;
    return viewsQuery.data.data.filter((view) => matchesEditorViewPath(currentItem, view.fileName));
  }, [viewsQuery.isSuccess, viewsQuery.data, currentItem?.kind, currentItem?.zuid]);

  const { setViewFiles } = useMatchingViews();
  const jsonView = useMemo(
    () => matchedViews?.find((view) => view.fileName.includes('.json')),
    [matchedViews]
  );
  const zhtmlView = useMemo(
    () => matchedViews?.find((view) => view.fileName.includes('.zhtml')),
    [matchedViews]
  );

  const applyTemplateToCurrentItem = useCallback(
    async (templateBasePath: string) => {
      if (!currentModel?.zuid) return;
      const basePath = templateBasePath.trim();
      if (!basePath) return;

      setIsApplyingTemplate(true);
      try {
        const viewsData = viewsQuery.isSuccess
          ? viewsQuery.data.data
          : currentInstance?.zuid
            ? (await agent.views.getViews(currentInstance.zuid)).data
            : [];
        const template = resolveTemplateFromViews(viewsData, basePath);
        if (!template?.jsonView?.code) {
          throw new Error('Starter layout JSON view is missing.');
        }
        const currentScope = getScopeForModelZuid(currentModel?.zuid);
        const resolvedScope = currentScope ?? parseStoredPropertySelection()?.scope ?? null;
        const templateModelZuid = template.meta?.availableToModels?.[0] ?? '';
        if (
          !canTemplateEntryBeUsedForModel(
            { meta: template.meta, modelZuid: templateModelZuid },
            currentModel.zuid
          )
        ) {
          throw new Error('This starter layout is bound to a different content model.');
        }
        if (
          !canTemplateEntryBeUsedForScope(
            {
              meta: template.meta,
              modelZuid: templateModelZuid
            },
            resolvedScope
          )
        ) {
          throw new Error('This starter layout does not syndicate to the current model scope.');
        }

        const templateLayout =
          safeJsonParse<LayoutTree>(template.jsonView.code) ?? buildLayoutTreeFromCanvas([]);

        const templateMap = collectTemplateNodes(templateLayout);
        const items = buildCanvasElementsFromLayout(templateLayout, templateMap, {
          preferLatestBlockVariant: true
        }).map((item) =>
          item.type === 'block'
            ? {
                ...item,
                obj: {
                  ...item.obj,
                  blockFieldsReadOnly: currentItem?.kind === 'template' ? undefined : true
                }
              }
            : item
        );
        setCanvasElements(items);
        appToast.success('Starter layout applied to canvas.');
      } catch (error) {
        appToast.error(
          'Failed to apply starter layout',
          error instanceof Error ? error.message : 'Please try again.'
        );
      } finally {
        setIsApplyingTemplate(false);
      }
    },
    [
      currentModel?.zuid,
      currentItem?.kind,
      setCanvasElements,
      currentInstance?.zuid,
      viewsQuery.isSuccess,
      viewsQuery.data
    ]
  );

  const requestApplyTemplate = useCallback((templateBasePath: string) => {
    const basePath = templateBasePath.trim();
    if (!basePath) return;
    setTemplateConfirmBasePath(basePath);
    setIsTemplateConfirmOpen(true);
  }, []);

  const handleConfirmApplyTemplate = useCallback(() => {
    const basePath = templateConfirmBasePath.trim();
    if (!basePath) return;
    setIsTemplateConfirmOpen(false);
    void applyTemplateToCurrentItem(basePath);
    setTemplateConfirmBasePath('');
  }, [applyTemplateToCurrentItem, templateConfirmBasePath]);

  useEffect(() => {
    if (!matchedViews || matchedViews.length === 0) {
      setViewFiles(undefined, undefined);
      lastLoadedViewRef.current = null;
      clearVersion();
      return;
    }

    setViewFiles(jsonView?.ZUID, zhtmlView?.ZUID);
  }, [matchedViews, jsonView, zhtmlView, setViewFiles, clearVersion]);

  useEffect(() => {
    if (!viewsQuery.isSuccess) return;
    if (!currentInstance?.zuid || !currentItem?.zuid) return;
    if (matchedViews && matchedViews.length > 0) return;

    const itemZuid = currentItem.zuid;
    const creatingViewSet = creatingViewRef.current;
    if (creatingViewSet.has(itemZuid)) return;
    creatingViewSet.add(itemZuid);

    let isActive = true;

    const createViews = async () => {
      setIsViewLoading(true);
      // Create bare-minimum PVL views so the canvas can load for new items.
      let layoutTree = buildLayoutTreeFromCanvas([]);
      let jsonCode = JSON.stringify(layoutTree);
      let zhtmlCode = buildHtmlFromLayoutTree(layoutTree);
      const jsonPath = buildEditorViewPath(currentItem, 'json');
      const zhtmlPath = buildEditorViewPath(currentItem, 'zhtml');
      const selectedTemplateBasePath = getStoredTemplateBasePath();

      try {
        const latestViewsResponse = await agent.views.getViews(currentInstance.zuid);
        queryClient.setQueryData(['view-files', currentInstance.zuid], latestViewsResponse);
        const existingJsonView = latestViewsResponse.data.find((view) => view.fileName === jsonPath);
        const existingZhtmlView = latestViewsResponse.data.find(
          (view) => view.fileName === zhtmlPath
        );

        if (existingJsonView?.ZUID && existingZhtmlView?.ZUID) {
          setViewFiles(existingJsonView.ZUID, existingZhtmlView.ZUID);
          if (!useCanvasElements.getState().isDirty || currentItem?.kind === 'template') {
            const existingJsonCode =
              typeof existingJsonView.code === 'string' && existingJsonView.code.trim()
                ? existingJsonView.code
                : (await agent.views.getView(currentInstance.zuid, existingJsonView.ZUID)).data.code;
            const existingLayout =
              safeJsonParse<LayoutTree>(existingJsonCode) ?? buildLayoutTreeFromCanvas([]);
            const templateMap = collectTemplateNodes(existingLayout);
            const items = buildCanvasElementsFromLayout(existingLayout, templateMap, {
              preferLatestBlockVariant: Boolean(selectedTemplateBasePath)
            });
            setCanvasElements(items, { markDirty: false });
          }
          creatingViewSet.delete(itemZuid);
          return;
        }

        if (selectedTemplateBasePath) {
          const template = resolveTemplateFromViews(viewsQuery.data.data, selectedTemplateBasePath);
          const currentScope = getScopeForModelZuid(currentModel?.zuid);
          const resolvedScope = currentScope ?? parseStoredPropertySelection()?.scope ?? null;
          const templateModelZuid = template?.meta?.availableToModels?.[0] ?? '';
          const modelMatches = canTemplateEntryBeUsedForModel(
            { meta: template?.meta, modelZuid: templateModelZuid },
            currentModel?.zuid
          );
          const canSyndicate = canTemplateEntryBeUsedForScope(
            {
              meta: template?.meta,
              modelZuid: templateModelZuid
            },
            resolvedScope
          );

          if (template?.jsonView?.code && modelMatches && canSyndicate) {
            const parsedTemplateLayout =
              safeJsonParse<LayoutTree>(template.jsonView.code) ?? layoutTree;
            layoutTree = parsedTemplateLayout;
            jsonCode = template.jsonView.code;
            zhtmlCode = template.zhtmlView?.code ?? buildHtmlFromLayoutTree(parsedTemplateLayout);
          }
        }

        const [jsonResponse, zhtmlResponse] = await Promise.all([
          agent.views.createView(currentInstance.zuid, jsonPath, jsonCode, 'ajax-json'),
          agent.views.createView(currentInstance.zuid, zhtmlPath, zhtmlCode, 'ajax-html')
        ]);

        if (!isActive) return;

        const jsonView =
          (jsonResponse as { data?: ViewFilesResponse['data'][number] }).data ??
          (jsonResponse as ViewFilesResponse['data'][number]);
        const zhtmlView =
          (zhtmlResponse as { data?: ViewFilesResponse['data'][number] }).data ??
          (zhtmlResponse as ViewFilesResponse['data'][number]);

        queryClient.setQueryData<ViewFilesResponse>(
          ['view-files', currentInstance.zuid, currentModel?.zuid, itemZuid],
          (old) => {
            const existing = old?.data ?? [];
            const filtered = existing.filter(
              (view) => view.fileName !== jsonPath && view.fileName !== zhtmlPath
            );
            const nextData = [jsonView, zhtmlView, ...filtered].filter(Boolean);
            return {
              _meta: old?._meta ?? {
                timestamp: new Date().toISOString(),
                totalResults: nextData.length,
                start: 0,
                offset: 0,
                limit: nextData.length
              },
              data: nextData
            };
          }
        );

        setViewFiles(jsonView?.ZUID, zhtmlView?.ZUID);
        if (!useCanvasElements.getState().isDirty || currentItem?.kind === 'template') {
          const templateMap = collectTemplateNodes(layoutTree);
          const items = buildCanvasElementsFromLayout(layoutTree, templateMap, {
            preferLatestBlockVariant: Boolean(selectedTemplateBasePath)
          });
          setCanvasElements(items, { markDirty: false });
        }
        creatingViewSet.delete(itemZuid);
      } catch {
        creatingViewSet.delete(itemZuid);
      } finally {
        if (isActive) {
          setIsViewLoading(false);
        }
      }
    };

    createViews();

    return () => {
      isActive = false;
      creatingViewSet.delete(itemZuid);
    };
  }, [
    viewsQuery.isSuccess,
    viewsQuery.data,
    matchedViews,
    currentInstance?.zuid,
    currentItem?.kind,
    currentItem?.zuid,
    currentModel?.zuid,
    queryClient,
    setViewFiles,
    setCanvasElements
  ]);

  useEffect(() => {
    if (!jsonView?.ZUID || !currentInstance?.zuid) {
      clearVersion();
      setIsViewLoading(false);
      return;
    }

    let isActive = true;
    const loadVersions = async () => {
      try {
        const versionData = await fetchViewVersions(currentInstance.zuid, jsonView.ZUID);
        if (!isActive) return;
        setVersion(versionData);
        setIsPublished(null);
      } catch {
        if (!isActive) return;
        clearVersion();
      }
    };

    loadVersions();

    return () => {
      isActive = false;
    };
  }, [jsonView?.ZUID, currentInstance?.zuid, setVersion, clearVersion, setIsPublished]);

  const settingsQuery = useGetSettings();
  const { previewKey, setPreviewKey } = usePreviewKey();
  useEffect(() => {
    if (settingsQuery.isSuccess) {
      const previewValue = settingsQuery.data.data.find(
        (setting) => setting.key === PREVIEW_LOCK_PASSWORD_KEY
      );

      if (previewValue) setPreviewKey(previewValue.value);
    }
  }, [settingsQuery.isSuccess, settingsQuery.data, setPreviewKey]);

  useEffect(() => {
    setApplyTemplate((templateBasePath: string) => {
      requestApplyTemplate(templateBasePath);
    });
    return () => {
      setApplyTemplate(undefined);
    };
  }, [requestApplyTemplate, setApplyTemplate]);

  useEffect(() => {
    setIsApplying(isApplyingTemplate);
  }, [isApplyingTemplate, setIsApplying]);

  useEffect(() => {
    return () => {
      setIsApplying(false);
    };
  }, [setIsApplying]);

  const rootElements = useMemo(
    () => canvasElements.filter((element) => (element.parentColumnId ?? 'canvas') === 'canvas'),
    [canvasElements]
  );
  const viewportWidth = canvasSize === 'desktop' ? null : CANVAS_VIEWPORT_WIDTHS[canvasSize];
  const useFixedViewport = viewportWidth !== null;
  const viewportLabel = useMemo(() => {
    if (canvasSize === 'desktop') return 'Auto width';
    return `${viewportWidth ?? ''}px`;
  }, [canvasSize, viewportWidth]);
  const viewportBadgeTimeoutRef = useRef<number | null>(null);
  const [showViewportBadge, setShowViewportBadge] = useState(false);

  useEffect(() => {
    setShowViewportBadge(true);
    if (viewportBadgeTimeoutRef.current) {
      window.clearTimeout(viewportBadgeTimeoutRef.current);
    }
    viewportBadgeTimeoutRef.current = window.setTimeout(() => {
      setShowViewportBadge(false);
      viewportBadgeTimeoutRef.current = null;
    }, 2000);
    return () => {
      if (viewportBadgeTimeoutRef.current) {
        window.clearTimeout(viewportBadgeTimeoutRef.current);
        viewportBadgeTimeoutRef.current = null;
      }
    };
  }, [canvasSize]);

  useEffect(() => {
    if (!jsonView?.ZUID || !currentInstance?.zuid) {
      clearVersion();
      return;
    }

    const versionToken = currentVersion ? String(currentVersion) : 'latest';
    const viewLoadKey = `${jsonView.ZUID}:${currentItem?.zuid ?? ''}:${versionToken}:${
      previewKey ?? ''
    }:${currentInstance?.randomHash ?? ''}`;
    const forceLoad = lastVersionTokenRef.current !== versionToken;

    if (lastLoadedViewRef.current === viewLoadKey) return;

    let isActive = true;

    const loadView = async () => {
      setIsViewLoading(true);
      try {
        const view = currentVersion
          ? await agent.views.getViewVersion(currentInstance.zuid, jsonView.ZUID, currentVersion)
          : await agent.views.getView(currentInstance.zuid, jsonView.ZUID);

        const viewFileName = view.data.fileName;
        const pvlFilePath =
          currentItem?.kind === 'template' ? '' : (currentItem?.zuid ?? viewFileName);
        const previewKeyValue = previewKey ?? '';
        const codeLayout = safeJsonParse<LayoutTree>(view.data.code) ?? undefined;
        let pvlLayout: LayoutTree | undefined;

        const latestVersion = jsonView?.version;
        const shouldUsePvl =
          currentItem?.kind !== 'template' &&
          currentInstance.randomHash &&
          pvlFilePath &&
          previewKeyValue &&
          (currentVersion === undefined || currentVersion === latestVersion);

        if (shouldUsePvl) {
          try {
            const pvlResponse = await fetchPvlFile(
              currentInstance.randomHash,
              pvlFilePath,
              previewKeyValue,
              'json',
              'z/pvl',
              undefined,
              true,
              { _bypassError: true }
            );
            if (typeof pvlResponse !== 'string') {
              pvlLayout = pvlResponse;
            }
          } catch {
            // ignore PVL layout if request fails
          }
        }

        const layout = pvlLayout ?? codeLayout;

        if (!layout || !isActive) return;

        const templateMap = collectTemplateNodes(codeLayout ?? pvlLayout);
        const items = buildCanvasElementsFromLayout(layout, templateMap, {
          preferLatestBlockVariant: currentItem?.kind === 'template'
        });
        const { isDirty } = useCanvasElements.getState();
        if (isDirty && !forceLoad && currentItem?.kind !== 'template') return;
        setCanvasElements(items, { markDirty: false });
        lastLoadedViewRef.current = viewLoadKey;
        lastVersionTokenRef.current = versionToken;
      } catch {
        // noop: leave canvas as-is if view fetch fails
      } finally {
        if (isActive) {
          setIsViewLoading(false);
        }
      }
    };

    loadView();

    return () => {
      isActive = false;
    };
  }, [
    jsonView,
    currentInstance?.zuid,
    currentInstance?.randomHash,
    currentItem?.kind,
    currentItem?.zuid,
    currentVersion,
    previewKey,
    setCanvasElements,
    clearVersion
  ]);

  const isCanvasLoading = viewsQuery.isLoading || viewsQuery.isFetching || isViewLoading;

  useEffect(() => {
    setCanvasLoading(isCanvasLoading);
  }, [isCanvasLoading, setCanvasLoading]);

  return (
    <div
      style={
        viewportWidth
          ? {
              width: `min(calc(100vw - (var(--editor-panel-gap) * 2)), ${viewportWidth}px)`
            }
          : undefined
      }
      className={cn(
        'bg-background/70 text-foreground rounded-xl sm:rounded-2xl fixed mx-auto bottom-[var(--editor-panel-gap)] top-28 sm:top-16 right-[var(--editor-panel-gap)] left-[var(--editor-panel-gap)] sm:right-[calc(var(--editor-properties-width)+var(--editor-panel-gap))] overflow-auto border border-border/70 shadow-none sm:shadow-[0_24px_60px_rgba(15,23,42,0.16)] backdrop-blur-xl transition-all ease-[cubic-bezier(0.2,0.8,0.2,1)] z-30',
        isPreviewing ? 'p-0 sm:p-0' : 'p-3 sm:p-4',
        canvasSize === 'desktop' ? 'duration-700' : 'duration-500',
        !useFixedViewport && isOpen
          ? 'sm:left-[calc(var(--editor-bank-width)+var(--editor-panel-gap))]'
          : !useFixedViewport
            ? 'sm:left-[var(--editor-panel-gap)]'
            : '',
        useFixedViewport ? 'sm:left-1/2 sm:-translate-x-1/2 sm:right-auto' : 'sm:w-auto'
      )}
    >
      <CanvasHeadTags />
      {!isPreviewing && showViewportBadge && (
        <div className="pointer-events-none absolute left-1/2 top-2 z-20 -translate-x-1/2">
          <div className="rounded-full border border-border/70 bg-background/90 px-3 py-1 text-[11px] font-semibold text-muted-foreground shadow-sm">
            {viewportLabel}
          </div>
        </div>
      )}
      {!isPreviewing && (
        <div
          aria-hidden="true"
          className="absolute inset-3 sm:inset-4 rounded-xl sm:rounded-2xl app-surface pointer-events-none"
        />
      )}
      <div
        className="relative z-10 h-full"
        onPointerDown={(event) => {
          const target = event.target as HTMLElement | null;
          if (shouldIgnoreDragStart(event.target)) return;
          if (target?.closest('[data-dnd-id]')) return;
          setSelectedElementId(undefined);
        }}
      >
        {isCanvasLoading && !isPreviewing && (
          <div className="absolute inset-4 z-20 flex items-center justify-center rounded-xl sm:rounded-2xl bg-background/80 backdrop-blur-sm">
            <div className="flex items-center gap-3 rounded-xl border border-border/70 bg-background/90 px-4 py-3 shadow-sm">
              <Loader2 className="size-4 animate-spin text-muted-foreground" />
              <p className="text-sm font-semibold text-foreground">Loading canvas</p>
            </div>
          </div>
        )}
        {isSavingViews && !isPreviewing && (
          <div className="absolute inset-4 z-30 flex items-center justify-center rounded-xl sm:rounded-2xl bg-background/70 backdrop-blur-[1px]">
            <div className="flex items-center gap-3 rounded-xl border border-border/70 bg-background/90 px-4 py-3 shadow-sm">
              <Loader2 className="size-4 animate-spin text-muted-foreground" />
              <p className="text-sm font-semibold text-foreground">Saving layout</p>
            </div>
          </div>
        )}
        {isPreviewing ? (
          previewUrl ? (
            <iframe
              src={previewUrl}
              title="Page preview"
              className="h-full w-full rounded-xl sm:rounded-2xl border-0 bg-background"
            />
          ) : (
            <div className="h-full w-full flex items-center justify-center">
              <div className="text-center max-w-xs">
                <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-muted/60 text-muted-foreground shadow-sm">
                  <Columns2 className="size-5" />
                </div>
                <p className="text-sm font-semibold text-foreground">Select an item to preview</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Choose a model item to load the live preview URL.
                </p>
              </div>
            </div>
          )
        ) : (
          <div
            id="canvas-root"
            data-canvas-root="true"
            data-canvas-viewport={canvasSize}
            className="h-full rounded-xl sm:rounded-2xl"
          >
            <DroppableElement
              id="canvas"
              showHint={false}
              className="pt-6 pb-24 sm:pt-8 sm:pb-16"
            >
              <SortableContext
                strategy={verticalListSortingStrategy}
                items={rootElements.map((i) => i.id)} // Sortable expects ids
              >
                <div className={cn('flex flex-col', isDragging && 'pb-10 gap-6')}>
                  {isDragging && rootElements.length === 0 && (
                    <DropIndicatorLine label="Drop here" />
                  )}
                  {rootElements.map((element, index) => (
                    <Fragment key={element.id}>
                      {showRootIndicator && rootIndicatorIndex === index && <DropIndicatorLine />}
                      <CanvasElement
                        element={element}
                        index={index}
                        siblingCount={rootElements.length}
                      />
                    </Fragment>
                  ))}
                  {showRootIndicator &&
                    rootIndicatorIndex === rootElements.length &&
                    rootElements.length > 0 && <DropIndicatorLine />}
                </div>
              </SortableContext>
            </DroppableElement>
          </div>
        )}
      </div>
      <Dialog
        open={isTemplateConfirmOpen}
        onOpenChange={(nextOpen) => {
          if (isApplyingTemplate && !nextOpen) return;
          setIsTemplateConfirmOpen(nextOpen);
          if (!nextOpen) {
            setTemplateConfirmBasePath('');
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Apply Starter Layout</DialogTitle>
            <DialogDescription>
              Replace the current canvas layout with this starter layout?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setIsTemplateConfirmOpen(false);
                setTemplateConfirmBasePath('');
              }}
              disabled={isApplyingTemplate}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleConfirmApplyTemplate}
              disabled={isApplyingTemplate || !templateConfirmBasePath.trim()}
            >
              {isApplyingTemplate ? 'Applying...' : 'Apply starter layout'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {/* {viewsQuery.isLoading && <div className="text-sm text-gray-500">Loading views…</div>}
      {viewsQuery.isError && <div className="text-sm text-red-600">Failed to load views.</div>}
      {viewsQuery.isSuccess && numberOfMatchedViews <= 0 && (
        <div className="text-sm text-gray-500">No matching view for this item.</div>
      )} */}
      {/* {zQuery.isSuccess && <PageEditor layout={zQuery.data} />} */}
    </div>
  );
}
