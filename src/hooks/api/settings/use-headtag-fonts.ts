import { useQuery } from '@tanstack/react-query';

import { resolveCssImports, sanitizeCssText } from '@/lib/css-utils';
import { extractFontFaceBlocks, extractFontFamilies } from '@/lib/font-utils';
import {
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

interface HeadtagFontsResult {
  fonts: string[];
  fontFaceCss: string;
}

export function useHeadtagFonts() {
  const settingsQuery = useCanvasSettings();
  const { currentInstance } = useCurrentInstance();
  const { previewKey } = usePreviewKey();
  const headtagsQuery = useGetHeadtags();

  const draftSettings = useCanvasSettingsDraft((state) => state.draft);
  const settings = draftSettings ?? settingsQuery.data?.settings;
  const randomHash = currentInstance?.randomHash;

  return useQuery<HeadtagFontsResult>({
    enabled: Boolean(settings && currentInstance?.zuid),
    queryKey: [
      'headtag-fonts',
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
      if (!settings) return { fonts: [], fontFaceCss: '' };

      const cssBlocks: { css: string; baseUrl?: string }[] = [];
      const linkUrls: string[] = [];

      const customTags = parseHeadTagHtml(stripManagedGlobalHeadTags(settings.customHeadTags));
      if (customTags.styleBlocks.length > 0) {
        cssBlocks.push(
          ...customTags.styleBlocks.map((css) => ({
            css,
            baseUrl: typeof document !== 'undefined' ? document.baseURI : undefined
          }))
        );
      }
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

      const normalizedLinkUrls = normalizeAssetUrls(linkUrls, {
        randomHash,
        previewKey
      });

      const linkCss = await Promise.all(
        normalizedLinkUrls.map(async (url) => {
          try {
            const headers =
              authToken && authUrls.has(url) ? { Authorization: `Bearer ${authToken}` } : undefined;
            const response = await fetch(url, { signal, headers });
            if (!response.ok) return { css: '', baseUrl: url };
            const cssText = await response.text();
            return { css: cssText, baseUrl: url };
          } catch {
            return { css: '', baseUrl: url };
          }
        })
      );

      cssBlocks.push(...linkCss.filter((item) => item.css));

      const fontFamilies: string[] = [];
      const fontFaceBlocks: string[] = [];

      for (const block of cssBlocks) {
        try {
          const seen = new Set<string>();
          const resolved = await resolveCssImports(
            block.css,
            block.baseUrl,
            signal,
            seen
          );
          const sanitized = sanitizeCssText(resolved);
          fontFamilies.push(...extractFontFamilies(sanitized));
          fontFaceBlocks.push(...extractFontFaceBlocks(sanitized));
        } catch {
          // ignore parse errors
        }
      }

      return {
        fonts: uniq(fontFamilies),
        fontFaceCss: uniq(fontFaceBlocks).join('\n')
      };
    }
  });
}
