import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { resolveCssImports, sanitizeCssText } from '@/lib/css-utils';
import {
  extractCssClasses,
  filterEnabledHeadtags,
  mergeHeadtags,
  normalizeAssetUrls,
  parseHeadTagHtml,
  stripManagedGlobalHeadTags
} from '@/lib/headtag-utils';
import { getAuthToken } from '@/lib/utils';
import { getWebengineAssetUrl } from '@/lib/webengine';

import { useCurrentInstance } from '../accounts/use-current-instance';
import { useGetHeadtags } from '../instance/use-get-headtags';
import { useCanvasSettings } from './use-canvas-settings';
import { useCanvasSettingsDraft } from './use-canvas-settings-draft';
import { usePreviewKey } from './use-get-preview-key';

const uniq = (values: string[]) => Array.from(new Set(values));
const STYLE_TAG_SELECTOR = 'style[data-canvas-style="true"]';
const cssTextCache = new Map<string, string>();
const inflight = new Map<string, Promise<string>>();

const readCanvasStyleText = () => {
  if (typeof document === 'undefined') return '';
  return Array.from(document.querySelectorAll(STYLE_TAG_SELECTOR))
    .map((style) => style.textContent ?? '')
    .filter(Boolean)
    .join('\n');
};

const fetchCssText = async (
  url: string,
  options: { headers?: HeadersInit; signal?: AbortSignal } = {}
) => {
  if (cssTextCache.has(url)) {
    return cssTextCache.get(url) ?? '';
  }
  if (inflight.has(url)) {
    return inflight.get(url) ?? '';
  }
  const load = (async () => {
    try {
      const response = await fetch(url, { headers: options.headers, signal: options.signal });
      if (!response.ok) return '';
      return await response.text();
    } catch {
      return '';
    }
  })();
  inflight.set(url, load);
  try {
    const text = await load;
    if (text) cssTextCache.set(url, text);
    return text;
  } finally {
    inflight.delete(url);
  }
};

export function useHeadtagClasses() {
  const settingsQuery = useCanvasSettings();
  const { currentInstance } = useCurrentInstance();
  const { previewKey } = usePreviewKey();
  const headtagsQuery = useGetHeadtags();
  const queryClient = useQueryClient();

  const draftSettings = useCanvasSettingsDraft((state) => state.draft);
  const settings = draftSettings ?? settingsQuery.data?.settings;
  const randomHash = currentInstance?.randomHash;

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const head = document.head;
    if (!head) return undefined;

    const observer = new MutationObserver((mutations) => {
      let shouldInvalidate = false;
      for (const mutation of mutations) {
        if (mutation.type === 'childList') {
          mutation.addedNodes.forEach((node) => {
            if (node instanceof HTMLStyleElement && node.matches(STYLE_TAG_SELECTOR)) {
              shouldInvalidate = true;
            }
          });
          mutation.removedNodes.forEach((node) => {
            if (node instanceof HTMLStyleElement && node.matches(STYLE_TAG_SELECTOR)) {
              shouldInvalidate = true;
            }
          });
        }
        if (mutation.type === 'characterData') {
          const parent = mutation.target.parentElement;
          if (parent?.matches?.(STYLE_TAG_SELECTOR)) {
            shouldInvalidate = true;
          }
        }
      }
      if (shouldInvalidate) {
        queryClient.invalidateQueries({ queryKey: ['headtag-classes'] });
      }
    });

    observer.observe(head, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [queryClient]);

  return useQuery({
    enabled: Boolean(settings && currentInstance?.zuid),
    queryKey: [
      'headtag-classes',
      currentInstance?.zuid,
      randomHash,
      previewKey,
      settings,
      settings?.customHeadTags ?? '',
      settings?.showSiteCSS ?? false,
      settings?.showGlobalHeadTags ?? false,
      JSON.stringify(settings?.styleSheets ?? []),
      JSON.stringify(settings?.globalHeadTags ?? []),
      headtagsQuery.dataUpdatedAt ?? 0
    ],
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    queryFn: async ({ signal }) => {
      if (!settings) return [];

      const canvasStyleText = readCanvasStyleText();
      if (canvasStyleText.trim().length > 0) {
        const classes = extractCssClasses(canvasStyleText);
        return uniq(classes).sort((a, b) => a.localeCompare(b));
      }

      const cssBlocks: string[] = [];
      const linkUrls: string[] = [];

      const customTags = parseHeadTagHtml(stripManagedGlobalHeadTags(settings.customHeadTags));
      cssBlocks.push(...customTags.styleBlocks);
      linkUrls.push(...customTags.linkUrls);

      settings.styleSheets.forEach((sheet) => {
        if (sheet.url) linkUrls.push(sheet.url);
      });

      let siteCss: string | undefined;
      if (settings.showSiteCSS && randomHash && previewKey) {
        siteCss = getWebengineAssetUrl(randomHash, 'css', previewKey);
        if (siteCss) linkUrls.push(siteCss);
      }

      if (settings.showGlobalHeadTags) {
        const globalHeadTags = mergeHeadtags(
          settings.globalHeadTags,
          headtagsQuery.data?.data ?? []
        );
        filterEnabledHeadtags(globalHeadTags)
          .filter((tag) => tag.type === 'link')
          .forEach((tag) => {
            const href = tag.attributes?.href;
            const rel = tag.attributes?.rel?.toLowerCase();
            if (href && rel === 'stylesheet') linkUrls.push(href);
          });
      }

      const authToken = getAuthToken();
      const authUrls = new Set<string>();
      if (siteCss) {
        const [normalizedSiteCss] = normalizeAssetUrls([siteCss], { randomHash, previewKey });
        if (normalizedSiteCss) authUrls.add(normalizedSiteCss);
      }

      const resolvedBlocks = await Promise.all(
        cssBlocks.map(async (block) => {
          const baseUrl =
            typeof document !== 'undefined' ? document.baseURI || window.location.href : undefined;
          const seenImports = new Set<string>();
          const resolved = await resolveCssImports(block, baseUrl, signal, seenImports);
          return sanitizeCssText(resolved);
        })
      );

      const normalizedLinkUrls = normalizeAssetUrls(linkUrls, {
        randomHash,
        previewKey
      });

      const cssFromLinks = await Promise.all(
        normalizedLinkUrls.map(async (url) => {
          const headers =
            authToken && authUrls.has(url) ? { Authorization: `Bearer ${authToken}` } : undefined;
          const textWithAuth = await fetchCssText(url, { headers, signal });
          if (textWithAuth) {
            const seenImports = new Set<string>();
            const resolved = await resolveCssImports(textWithAuth, url, signal, seenImports);
            return sanitizeCssText(resolved);
          }
          if (headers) {
            const textWithoutAuth = await fetchCssText(url, { signal });
            if (!textWithoutAuth) return '';
            const seenImports = new Set<string>();
            const resolved = await resolveCssImports(textWithoutAuth, url, signal, seenImports);
            return sanitizeCssText(resolved);
          }
          return '';
        })
      );

      const combined = [...resolvedBlocks, ...cssFromLinks].filter(Boolean);
      const classes = combined.flatMap((cssText) => extractCssClasses(cssText));

      return uniq(classes).sort((a, b) => a.localeCompare(b));
    }
  });
}
