import { useMemo } from 'react';

import { useCurrentInstance } from '@/hooks/api/accounts/use-current-instance';
import { useGetHeadtags } from '@/hooks/api/instance/use-get-headtags';
import { useParsleyPreview } from '@/hooks/api/render/use-parsley-preview';
import { useCanvasSettings } from '@/hooks/api/settings/use-canvas-settings';
import { useCanvasSettingsDraft } from '@/hooks/api/settings/use-canvas-settings-draft';
import { usePreviewKey } from '@/hooks/api/settings/use-get-preview-key';
import { hasParsley } from '@/lib/content-html';
import {
  filterEnabledHeadtags,
  type HeadTagLike,
  mergeHeadtags,
  normalizeAssetUrls,
  parseHeadTagHtml,
  stripManagedGlobalHeadTags
} from '@/lib/headtag-utils';
import { ParsleyPreviewRequestError } from '@/lib/parsley-preview';
import {
  PREVIEW_LOADING_CONTENT_CLASS,
  PREVIEW_LOADING_LABEL,
  PREVIEW_LOADING_SPINNER_CLASS,
  PREVIEW_LOADING_WRAPPER_CLASS
} from '@/lib/preview-loading';
import { cn } from '@/lib/utils';
import { getWebengineAssetUrl, getWebengineHost, getWebengineUrl } from '@/lib/webengine';

import IsolatedHtmlPreview from './isolated-html-preview';

const VOID_HEAD_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr'
]);

const escapeHtmlAttribute = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

const renderHeadTag = (tag: HeadTagLike) => {
  const type = tag.type?.trim().toLowerCase();
  if (!type) return '';
  const attributes = Object.entries(tag.attributes ?? {})
    .filter(([name]) => Boolean(name))
    .map(([name, value]) => `${name}="${escapeHtmlAttribute(String(value ?? ''))}"`)
    .join(' ');
  const openingTag = attributes ? `<${type} ${attributes}>` : `<${type}>`;
  if (VOID_HEAD_TAGS.has(type)) return openingTag;
  return `${openingTag}</${type}>`;
};

const collectCustomHeadExtras = (raw: string) => {
  if (!raw || typeof DOMParser === 'undefined') return [] as string[];
  const doc = new DOMParser().parseFromString(raw, 'text/html');
  const nodes = doc.head?.childNodes?.length
    ? Array.from(doc.head.childNodes)
    : Array.from(doc.body.childNodes);

  return nodes
    .map((node) => {
      if (!(node instanceof Element)) return '';
      const tagName = node.tagName.toLowerCase();
      if (tagName === 'style' || tagName === 'script') return '';
      if (tagName === 'link' && node.getAttribute('rel')?.toLowerCase() === 'stylesheet') {
        return '';
      }
      return node.outerHTML?.trim() ?? '';
    })
    .filter(Boolean);
};

const escapeInlineScript = (content: string) => content.replace(/<\/script/gi, '<\\/script');

interface Props {
  html: string;
  className?: string;
  mode?: 'inline' | 'isolated';
  showMissingRequiredFieldsPlaceholder?: boolean;
}

export default function ParsleyPreview({
  html,
  className,
  mode = 'inline',
  showMissingRequiredFieldsPlaceholder = false
}: Props) {
  const trimmed = html?.trim() ?? '';
  const shouldHydrate = useMemo(() => hasParsley(trimmed), [trimmed]);

  const { currentInstance } = useCurrentInstance();
  const { previewKey } = usePreviewKey();
  const headtagsQuery = useGetHeadtags();
  const settingsQuery = useCanvasSettings();
  const draftSettings = useCanvasSettingsDraft((state) => state.draft);
  const settings = draftSettings ?? settingsQuery.data?.settings;

  const preview = useParsleyPreview(trimmed, { enabled: shouldHydrate });
  const previewErrorStatus =
    preview.error instanceof ParsleyPreviewRequestError ? preview.error.status : undefined;
  const shouldSuppressParsleyOnError =
    mode === 'isolated' &&
    showMissingRequiredFieldsPlaceholder &&
    shouldHydrate &&
    preview.isError;
  const shouldShowMissingRequiredPlaceholder =
    shouldSuppressParsleyOnError &&
    previewErrorStatus === 400;
  const hydratedHtml = preview.isError ? undefined : preview.data;
  const resolvedHtml = shouldHydrate ? hydratedHtml ?? trimmed : trimmed;
  const isLoading = shouldHydrate && !preview.data && preview.isFetching;

  const normalizedPreview = useMemo(() => {
    if (mode !== 'isolated') {
      return { html: resolvedHtml, headHtml: '', bodyEndHtml: '' };
    }
    if (!resolvedHtml || typeof DOMParser === 'undefined') {
      return { html: resolvedHtml, headHtml: '', bodyEndHtml: '' };
    }
    const baseHrefValue = getWebengineUrl(currentInstance?.randomHash, '/')
      || window.location.origin;
    const webengineHost = getWebengineHost(currentInstance?.randomHash);
    const previewParam = previewKey ? String(previewKey) : '';

    const shouldAttachPreviewKey = (url: string) => {
      if (!previewParam) return false;
      if (!url) return false;
      if (/^(data:|blob:|mailto:|tel:)/i.test(url)) return false;
      const isRelative = !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(url);
      if (isRelative) return true;
      try {
        const parsed = new URL(url, baseHrefValue);
        return Boolean(webengineHost && parsed.host === webengineHost);
      } catch {
        return false;
      }
    };

    const appendPreviewKey = (url: string) => {
      if (!shouldAttachPreviewKey(url)) return url;
      try {
        const parsed = new URL(url, baseHrefValue);
        if (!parsed.searchParams.has('zpw')) {
          parsed.searchParams.set('zpw', previewParam);
        }
        return parsed.toString();
      } catch {
        return url;
      }
    };

    const rewriteSrcset = (value: string) => {
      if (!value) return value;
      return value
        .split(',')
        .map((candidate) => {
          const trimmedCandidate = candidate.trim();
          if (!trimmedCandidate) return '';
          const [url, ...rest] = trimmedCandidate.split(/\s+/);
          const nextUrl = appendPreviewKey(url);
          return [nextUrl, ...rest].join(' ');
        })
        .filter(Boolean)
        .join(', ');
    };

    const doc = new DOMParser().parseFromString(resolvedHtml, 'text/html');
    const hasDocumentShell = /<\s*(html|head|body)\b/i.test(resolvedHtml);
    const embeddedHeadTags: string[] = [];
    const embeddedBodyEndTags: string[] = [];

    if (hasDocumentShell) {
      Array.from(doc.head.children).forEach((node) => {
        const tagName = node.tagName.toLowerCase();
        if (tagName === 'style') {
          embeddedHeadTags.push(node.outerHTML);
          return;
        }
        if (tagName === 'link' && node.getAttribute('rel')?.toLowerCase() === 'stylesheet') {
          embeddedHeadTags.push(node.outerHTML);
          return;
        }
        if (tagName === 'script') {
          embeddedBodyEndTags.push(node.outerHTML);
        }
      });
    }

    doc.querySelectorAll('img').forEach((img) => {
      const src = img.getAttribute('src') ?? '';
      const dataSrc =
        img.getAttribute('data-src')
        ?? img.getAttribute('data-lazy-src')
        ?? img.getAttribute('data-original')
        ?? '';
      const nextSrc = src || dataSrc;
      if (nextSrc) img.setAttribute('src', appendPreviewKey(nextSrc));

      const srcset = img.getAttribute('srcset') ?? '';
      const dataSrcset = img.getAttribute('data-srcset') ?? '';
      const nextSrcset = srcset || dataSrcset;
      if (nextSrcset) img.setAttribute('srcset', rewriteSrcset(nextSrcset));
    });

    doc.querySelectorAll('source').forEach((source) => {
      const srcset = source.getAttribute('srcset') ?? '';
      if (srcset) source.setAttribute('srcset', rewriteSrcset(srcset));
    });

    return {
      html: doc.body?.innerHTML ?? resolvedHtml,
      headHtml: embeddedHeadTags.join('\n'),
      bodyEndHtml: embeddedBodyEndTags.join('\n')
    };
  }, [mode, resolvedHtml, currentInstance?.randomHash, previewKey]);

  const previewAssets = useMemo(() => {
    if (mode !== 'isolated' || !settings) return { headHtml: '', bodyEndHtml: '' };

    const styleUrls = new Set<string>();
    const scriptUrls = new Set<string>();
    const extraHeadTags: string[] = [];

    settings.styleSheets.forEach((sheet) => {
      if (sheet.url) styleUrls.add(sheet.url);
    });
    settings.scripts.forEach((script) => {
      if (script.url) scriptUrls.add(script.url);
    });

    if (settings.showSiteCSS) {
      const siteCssUrl = getWebengineAssetUrl(currentInstance?.randomHash, 'css', previewKey);
      if (siteCssUrl) styleUrls.add(siteCssUrl);
    }
    if (settings.showSiteJS) {
      const siteJsUrl = getWebengineAssetUrl(currentInstance?.randomHash, 'js', previewKey);
      if (siteJsUrl) scriptUrls.add(siteJsUrl);
    }

    const customHeadRaw = stripManagedGlobalHeadTags(settings.customHeadTags);
    const customTags = parseHeadTagHtml(customHeadRaw);
    extraHeadTags.push(...collectCustomHeadExtras(customHeadRaw));

    customTags.linkUrls.forEach((url) => styleUrls.add(url));
    customTags.scriptUrls.forEach((url) => scriptUrls.add(url));

    if (settings.showGlobalHeadTags) {
      const globalHeadTags = mergeHeadtags(
        settings.globalHeadTags,
        headtagsQuery.data?.data ?? []
      );
      filterEnabledHeadtags(globalHeadTags).forEach((tag) => {
        const type = tag.type?.toLowerCase();
        if (type === 'link') {
          const href = tag.attributes?.href;
          const rel = tag.attributes?.rel?.toLowerCase();
          if (href && rel === 'stylesheet') {
            styleUrls.add(href);
            return;
          }
        }

        if (type === 'script') {
          const src = tag.attributes?.src;
          if (src) {
            scriptUrls.add(src);
            return;
          }
        }

        const renderedTag = renderHeadTag(tag);
        if (renderedTag) {
          extraHeadTags.push(renderedTag);
        }
      });
    }

    const normalizedStyleUrls = normalizeAssetUrls(Array.from(styleUrls), {
      randomHash: currentInstance?.randomHash,
      previewKey
    });
    const normalizedScriptUrls = normalizeAssetUrls(Array.from(scriptUrls), {
      randomHash: currentInstance?.randomHash,
      previewKey
    });

    const styleTags = normalizedStyleUrls
      .filter(Boolean)
      .map((url) => `<link rel="stylesheet" href="${url}">`);
    const inlineStyleTags = customTags.styleBlocks.map(
      (cssText) => `<style>${cssText}</style>`
    );
    const scriptTags = normalizedScriptUrls
      .filter(Boolean)
      .map((url) => `<script src="${url}"></script>`);
    const inlineScriptTags = customTags.scriptBlocks.map(
      (scriptContent) => `<script>${escapeInlineScript(scriptContent)}</script>`
    );

    return {
      headHtml: [...extraHeadTags, ...styleTags, ...inlineStyleTags].join('\n'),
      bodyEndHtml: [
        '<script>window.settings = window.settings || {};</script>',
        ...scriptTags,
        ...inlineScriptTags
      ].join('\n')
    };
  }, [
    mode,
    settings,
    currentInstance?.randomHash,
    previewKey,
    headtagsQuery.data?.data
  ]);

  const baseHref = useMemo(() => {
    if (mode !== 'isolated') return undefined;
    return getWebengineUrl(currentInstance?.randomHash, '/');
  }, [mode, currentInstance?.randomHash]);

  if (!trimmed) return null;

  if (isLoading) {
    return (
      <div
        className={cn(
          PREVIEW_LOADING_WRAPPER_CLASS,
          className
        )}
        data-canvas-preview="true"
      >
        <div className={PREVIEW_LOADING_CONTENT_CLASS}>
          <span className={PREVIEW_LOADING_SPINNER_CLASS} />
          <span>{PREVIEW_LOADING_LABEL}</span>
        </div>
      </div>
    );
  }

  if (shouldShowMissingRequiredPlaceholder) {
    return (
      <div
        className={cn(className)}
        data-canvas-preview="true"
        style={{
          border: '1px dashed rgba(148,163,184,0.8)',
          padding: '16px',
          borderRadius: '12px',
          background: 'rgba(15,23,42,0.04)',
          color: '#64748b',
          fontSize: '14px',
          lineHeight: 1.4
        }}
      >
        Fill out the required fields to render the block.
      </div>
    );
  }

  if (shouldSuppressParsleyOnError) {
    return (
      <div
        className={cn(className)}
        data-canvas-preview="true"
        style={{
          border: '1px dashed rgba(148,163,184,0.8)',
          padding: '16px',
          borderRadius: '12px',
          background: 'rgba(15,23,42,0.04)',
          color: '#64748b',
          fontSize: '14px',
          lineHeight: 1.4
        }}
      >
        Unable to render block preview.
      </div>
    );
  }

  if (!resolvedHtml) return null;

  if (mode === 'isolated') {
    const mergedHeadHtml = [previewAssets.headHtml, normalizedPreview.headHtml]
      .filter(Boolean)
      .join('\n');
    const mergedBodyEndHtml = [previewAssets.bodyEndHtml, normalizedPreview.bodyEndHtml]
      .filter(Boolean)
      .join('\n');

    return (
      <IsolatedHtmlPreview
        html={normalizedPreview.html ?? ''}
        className={className}
        headHtml={mergedHeadHtml}
        baseHref={baseHref}
        bodyEndHtml={mergedBodyEndHtml}
      />
    );
  }

  return (
    <div
      className={cn(className)}
      data-canvas-preview="true"
      dangerouslySetInnerHTML={{ __html: resolvedHtml }}
    />
  );
}
