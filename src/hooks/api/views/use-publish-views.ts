import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import agent from '@/api/agent';
import { useCurrentInstance } from '@/hooks/api/accounts/use-current-instance';
import { useCurrentItem } from '@/hooks/api/items/use-current-item';
import { useGetlayouts } from '@/hooks/api/layouts/use-get-layouts';
import { useCurrentModel } from '@/hooks/api/models/use-current-model';
import { useMatchingViews } from '@/hooks/api/views/use-matching-views';
import { useViewVersions } from '@/hooks/api/views/use-view-versions';
import { useCanvasElements } from '@/hooks/drag-and-drop/use-canvas-elements';
import { appToast } from '@/hooks/use-app-toast';
import { buildEditorViewPath } from '@/lib/editor-view-target';
import { buildHtmlFromLayoutTree, buildLayoutTreeFromCanvas } from '@/lib/layout-serializer';
import { fetchViewVersions } from '@/lib/view-versions';

export function usePublishViews() {
  const queryClient = useQueryClient();
  const { currentInstance } = useCurrentInstance();
  const { currentModel } = useCurrentModel();
  const { currentItem } = useCurrentItem();
  const { canvasElements } = useCanvasElements();
  const { viewJsonZUID, viewZhtmlZUID } = useMatchingViews();
  const { currentVersion, setVersion, clearVersion, setIsPublished } = useViewVersions();
  const layoutsQuery = useGetlayouts();

  const instanceZuid = currentInstance?.zuid;
  const itemZuid = currentItem?.zuid;
  const isTemplate = currentItem?.kind === 'template';
  const canPublish = Boolean(instanceZuid && itemZuid && currentVersion && !isTemplate);

  const mutation = useMutation({
    mutationFn: async () => {
      if (!instanceZuid || !itemZuid || !currentItem) {
        throw new Error('Select an instance and item before publishing.');
      }
      if (isTemplate) {
        throw new Error('Starter layouts cannot be published.');
      }
      if (!currentVersion) {
        throw new Error('Save the view before publishing.');
      }

      const layoutTree = buildLayoutTreeFromCanvas(canvasElements, layoutsQuery.data);
      const jsonCode = JSON.stringify(layoutTree);
      const zhtmlCode = buildHtmlFromLayoutTree(layoutTree);

      const jsonPath = buildEditorViewPath(currentItem, 'json');
      const zhtmlPath = buildEditorViewPath(currentItem, 'zhtml');

      const viewsResponse = await agent.views.getViews(instanceZuid);
      const viewMap = new Map(viewsResponse.data.map((view) => [view.fileName, view]));

      const jsonView = viewMap.get(jsonPath);
      const zhtmlView = viewMap.get(zhtmlPath);
      const jsonZuid = viewJsonZUID ?? jsonView?.ZUID;
      const zhtmlZuid = viewZhtmlZUID ?? zhtmlView?.ZUID;

      if (!jsonZuid || !zhtmlZuid) {
        throw new Error('You must save the view before publishing.');
      }

      const publishedVersion = currentVersion;
      await agent.views.publishView(instanceZuid, jsonZuid, jsonCode, publishedVersion);
      await agent.views.publishView(instanceZuid, zhtmlZuid, zhtmlCode, publishedVersion);

      try {
        const versionData = await fetchViewVersions(instanceZuid, jsonZuid);
        // Keep the UI focused on the version that was just published.
        setVersion({
          ...versionData,
          currentVersion: publishedVersion,
          publishVersion: publishedVersion
        });
        setIsPublished(true);
      } catch {
        clearVersion();
      }

      await queryClient.invalidateQueries({
        queryKey: ['view-files', instanceZuid, currentModel?.zuid, itemZuid]
      });

      return { jsonPath, zhtmlPath };
    },
    onSuccess: () => {
      appToast.success('Published successfully');
    },
    onError: (error) => {
      appToast.error(
        'Publish failed',
        error instanceof Error ? error.message : 'Please try again.'
      );
    }
  });

  return useMemo(
    () => ({
      publish: mutation.mutateAsync,
      canPublish,
      isTemplate,
      ...mutation
    }),
    [canPublish, isTemplate, mutation]
  );
}
