import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import agent from '@/api/agent';
import { appToast } from '@/hooks/use-app-toast';
import {
  type HeadTagLike,
  mergeHeadtags,
  normalizeAssetUrls,
  stripManagedGlobalHeadTags
} from '@/lib/headtag-utils';
import type { CanvasSettings } from '@/types/canvas-settings';

import { useCurrentInstance } from '../accounts/use-current-instance';

const SETTINGS_VIEW_PATH = '/z/layouts/settings.json';

const normalizeGlobalHeadTags = (tags: HeadTagLike[]): CanvasSettings['globalHeadTags'] =>
  tags.map((tag) => ({
    type: tag.type,
    attributes: tag.attributes ?? {},
    ...(tag.enabled === false ? { enabled: false } : {})
  }));

const dedupeAssetList = (
  list: CanvasSettings['styleSheets'] | CanvasSettings['scripts']
) => {
  const keyed = new Map<string, string>();
  list.forEach((item) => {
    const [normalized] = normalizeAssetUrls([item.url]);
    if (!normalized || keyed.has(normalized)) return;
    keyed.set(normalized, item.name);
  });
  return Array.from(keyed.entries()).map(([url, name]) => ({
    name: String(name ?? '').trim(),
    url
  }));
};

const ensureGlobalHeadTags = async (
  instanceZuid: string,
  settings: CanvasSettings
): Promise<CanvasSettings> => {
  let globalHeadTags = settings.globalHeadTags;

  if (settings.showGlobalHeadTags) {
    try {
      const response = await agent.instance.getHeadtags(instanceZuid);
      globalHeadTags = normalizeGlobalHeadTags(mergeHeadtags(globalHeadTags, response.data));
    } catch {
      globalHeadTags = settings.globalHeadTags;
    }
  }

  return {
    ...settings,
    styleSheets: dedupeAssetList(settings.styleSheets),
    scripts: dedupeAssetList(settings.scripts),
    globalHeadTags,
    customHeadTags: stripManagedGlobalHeadTags(settings.customHeadTags)
  };
};

export function useSaveCanvasSettings() {
  const queryClient = useQueryClient();
  const { currentInstance } = useCurrentInstance();

  const mutation = useMutation({
    mutationFn: async (settings: CanvasSettings) => {
      const instanceZuid = currentInstance?.zuid;
      if (!instanceZuid) {
        throw new Error('Select an instance before saving canvas settings.');
      }

      const viewsResponse = await agent.views.getViews(instanceZuid);
      const settingsView = viewsResponse.data.find(
        (view) => view.fileName === SETTINGS_VIEW_PATH
      );

      const normalized = await ensureGlobalHeadTags(instanceZuid, settings);
      const code = JSON.stringify(normalized);

      if (settingsView?.ZUID) {
        await agent.views.updateView(instanceZuid, settingsView.ZUID, code);
      } else {
        await agent.views.createView(instanceZuid, SETTINGS_VIEW_PATH, code);
      }

      await queryClient.invalidateQueries({
        queryKey: ['canvas-settings', instanceZuid]
      });

      return normalized;
    },
    onSuccess: () => {
      appToast.success('Canvas settings saved');
    },
    onError: (error) => {
      appToast.error(
        'Failed to save canvas settings',
        error instanceof Error ? error.message : 'Please try again.'
      );
    }
  });

  return useMemo(
    () => ({
      save: mutation.mutateAsync,
      ...mutation
    }),
    [mutation]
  );
}
