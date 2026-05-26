import { useQuery } from '@tanstack/react-query';

import agent from '@/api/agent';
import { type HeadTagLike, mergeHeadtags } from '@/lib/headtag-utils';
import { safeJsonParse } from '@/lib/utils';
import type { CanvasSettings } from '@/types/canvas-settings';

import { useCurrentInstance } from '../accounts/use-current-instance';

const SETTINGS_VIEW_PATH = '/z/layouts/settings.json';

const defaultSettings: CanvasSettings = {
  classLists: [],
  styleSheets: [],
  scripts: [],
  showSiteCSS: true,
  showSiteJS: true,
  showGlobalHeadTags: true,
  globalHeadTags: [],
  customHeadTags: ''
};

const normalizeGlobalHeadTags = (tags: HeadTagLike[]): CanvasSettings['globalHeadTags'] =>
  tags.map((tag) => ({
    type: tag.type,
    attributes: tag.attributes ?? {},
    ...(tag.enabled === false ? { enabled: false } : {})
  }));

const normalizeSettings = (raw: unknown): CanvasSettings => {
  if (!raw || typeof raw !== 'object') return { ...defaultSettings };
  const settings = raw as CanvasSettings;

  const classLists = Array.isArray(settings.classLists) ? settings.classLists : [];
  const styleSheets = Array.isArray(settings.styleSheets) ? settings.styleSheets : [];
  const scripts = Array.isArray(settings.scripts) ? settings.scripts : [];
  const globalHeadTags = Array.isArray(settings.globalHeadTags) ? settings.globalHeadTags : [];

  const isLegacyGlobalAsset = (name: string) => name.toLowerCase() === 'global headtag';
  const resolveBoolean = (value: unknown, fallback: boolean) =>
    typeof value === 'boolean' ? value : fallback;

  return {
    classLists: classLists
      .map((entry) => ({ name: String(entry?.name ?? '').trim() }))
      .filter((entry) => entry.name.length > 0),
    styleSheets: styleSheets
      .map((entry) => ({
        name: String(entry?.name ?? '').trim(),
        url: String(entry?.url ?? '').trim()
      }))
      // Legacy data stored global headtags in styleSheets, causing double injection.
      .filter((entry) => entry.url.length > 0 && !isLegacyGlobalAsset(entry.name)),
    scripts: scripts
      .map((entry) => ({
        name: String(entry?.name ?? '').trim(),
        url: String(entry?.url ?? '').trim()
      }))
      // Legacy data stored global headtags in scripts, causing double injection.
      .filter((entry) => entry.url.length > 0 && !isLegacyGlobalAsset(entry.name)),
    showSiteCSS: resolveBoolean(settings.showSiteCSS, defaultSettings.showSiteCSS),
    showSiteJS: resolveBoolean(settings.showSiteJS, defaultSettings.showSiteJS),
    showGlobalHeadTags: resolveBoolean(
      settings.showGlobalHeadTags,
      defaultSettings.showGlobalHeadTags
    ),
    customHeadTags: typeof settings.customHeadTags === 'string' ? settings.customHeadTags : '',
    globalHeadTags: globalHeadTags
      .map((entry) => {
        if (!entry || typeof entry !== 'object') return null;
        const type = String((entry as { type?: string }).type ?? '').trim();
        if (!type) return null;
        const attributes = (entry as { attributes?: Record<string, string> }).attributes;
        const enabledValue = (entry as { enabled?: boolean }).enabled;
        const enabled = enabledValue === false ? false : undefined;
        return {
          type,
          attributes: attributes && typeof attributes === 'object' ? attributes : {},
          ...(enabled === false ? { enabled: false } : {})
        };
      })
      .filter((entry): entry is CanvasSettings['globalHeadTags'][number] => entry !== null)
  };
};

export function useCanvasSettings() {
  const { currentInstance } = useCurrentInstance();

  return useQuery({
    enabled: Boolean(currentInstance?.zuid),
    queryKey: ['canvas-settings', currentInstance?.zuid],
    queryFn: async () => {
      if (!currentInstance?.zuid) {
        return { settings: { ...defaultSettings } };
      }

      const viewsResponse = await agent.views.getViews(currentInstance.zuid);
      const settingsView = viewsResponse.data.find((view) => view.fileName === SETTINGS_VIEW_PATH);

      if (!settingsView?.code) {
        const response = await agent.instance.getHeadtags(currentInstance.zuid).catch(() => null);
        const mergedGlobalHeadTags = normalizeGlobalHeadTags(
          mergeHeadtags([], response?.data ?? [])
        );
        const nextSettings: CanvasSettings = {
          ...defaultSettings,
          globalHeadTags: mergedGlobalHeadTags
        };
        try {
          await agent.views.createView(
            currentInstance.zuid,
            SETTINGS_VIEW_PATH,
            JSON.stringify(nextSettings)
          );
        } catch {
          // Non-blocking: canvas can still run with in-memory defaults.
        }
        return { settings: nextSettings };
      }

      const parsed = safeJsonParse<CanvasSettings>(settingsView.code);
      const normalized = normalizeSettings(parsed);
      const shouldBackfillGlobalHeadtags =
        normalized.showGlobalHeadTags && normalized.globalHeadTags.length === 0;

      if (!shouldBackfillGlobalHeadtags) {
        return { settings: normalized };
      }

      const response = await agent.instance.getHeadtags(currentInstance.zuid).catch(() => null);
      const mergedGlobalHeadTags = normalizeGlobalHeadTags(
        mergeHeadtags([], response?.data ?? [])
      );

      if (mergedGlobalHeadTags.length === 0) {
        return { settings: normalized };
      }

      const nextSettings: CanvasSettings = {
        ...normalized,
        globalHeadTags: mergedGlobalHeadTags
      };
      try {
        await agent.views.updateView(
          currentInstance.zuid,
          settingsView.ZUID,
          JSON.stringify(nextSettings)
        );
      } catch {
        // Non-blocking: return the backfilled settings even if persistence fails.
      }
      return { settings: nextSettings };
    }
  });
}
