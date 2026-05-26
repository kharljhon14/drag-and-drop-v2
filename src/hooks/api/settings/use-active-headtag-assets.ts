import { useMemo } from 'react';

import { useCurrentInstance } from '@/hooks/api/accounts/use-current-instance';
import { useGetHeadtags } from '@/hooks/api/instance/use-get-headtags';
import {
  filterEnabledHeadtags,
  mergeHeadtags,
  normalizeAssetUrls,
  parseHeadTagHtml,
  stripManagedGlobalHeadTags
} from '@/lib/headtag-utils';
import { getWebengineAssetUrl } from '@/lib/webengine';

import { useCanvasSettings } from './use-canvas-settings';
import { useCanvasSettingsDraft } from './use-canvas-settings-draft';
import { usePreviewKey } from './use-get-preview-key';

export function useActiveHeadtagAssets() {
  const settingsQuery = useCanvasSettings();
  const { currentInstance } = useCurrentInstance();
  const { previewKey } = usePreviewKey();
  const headtagsQuery = useGetHeadtags();
  const draftSettings = useCanvasSettingsDraft((state) => state.draft);

  const settings = draftSettings ?? settingsQuery.data?.settings;

  const siteCssUrl = useMemo(() => {
    if (!settings?.showSiteCSS) return undefined;
    return getWebengineAssetUrl(currentInstance?.randomHash, 'css', previewKey);
  }, [settings, currentInstance?.randomHash, previewKey]);

  const siteJsUrl = useMemo(() => {
    if (!settings?.showSiteJS) return undefined;
    return getWebengineAssetUrl(currentInstance?.randomHash, 'js', previewKey);
  }, [settings, currentInstance?.randomHash, previewKey]);

  const styleUrls = useMemo(() => {
    if (!settings) return [];
    const urls = settings.styleSheets.map((sheet) => sheet.url).filter(Boolean);
    if (siteCssUrl) urls.push(siteCssUrl);

    const customTags = parseHeadTagHtml(stripManagedGlobalHeadTags(settings.customHeadTags));
    urls.push(...customTags.linkUrls);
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
          if (href && rel === 'stylesheet') urls.push(href);
        });
    }

    return normalizeAssetUrls(urls, {
      randomHash: currentInstance?.randomHash,
      previewKey
    });
  }, [settings, siteCssUrl, headtagsQuery.data?.data, currentInstance?.randomHash, previewKey]);

  const scriptUrls = useMemo(() => {
    if (!settings) return [];
    const urls = settings.scripts.map((script) => script.url).filter(Boolean);
    if (siteJsUrl) urls.push(siteJsUrl);
    const customTags = parseHeadTagHtml(stripManagedGlobalHeadTags(settings.customHeadTags));
    urls.push(...customTags.scriptUrls);
    if (settings.showGlobalHeadTags) {
      const globalHeadTags = mergeHeadtags(
        settings.globalHeadTags,
        headtagsQuery.data?.data ?? []
      );
      filterEnabledHeadtags(globalHeadTags)
        .filter((tag) => tag.type === 'script')
        .forEach((tag) => {
          const src = tag.attributes?.src;
          if (src) urls.push(src);
        });
    }
    return normalizeAssetUrls(urls, {
      randomHash: currentInstance?.randomHash,
      previewKey
    });
  }, [settings, siteJsUrl, headtagsQuery.data?.data, currentInstance?.randomHash, previewKey]);

  const inlineStyles = useMemo(() => {
    if (!settings) return '';
    const customTags = parseHeadTagHtml(stripManagedGlobalHeadTags(settings.customHeadTags));
    return customTags.styleBlocks.join('\n');
  }, [settings]);

  const inlineScripts = useMemo(() => {
    if (!settings) return [];
    const customTags = parseHeadTagHtml(stripManagedGlobalHeadTags(settings.customHeadTags));
    return customTags.scriptBlocks;
  }, [settings]);

  return {
    siteCssUrl,
    siteJsUrl,
    styleUrls,
    scriptUrls,
    inlineStyles,
    inlineScripts
  };
}
