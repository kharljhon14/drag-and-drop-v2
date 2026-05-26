import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';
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
import { buildBlockHtml, buildBlockParsley, parseBlockParsley } from '@/lib/block-variants';
import { buildEditorViewPath } from '@/lib/editor-view-target';
import { buildHtmlFromLayoutTree, buildLayoutTreeFromCanvas } from '@/lib/layout-serializer';
import { fetchViewVersions } from '@/lib/view-versions';

export const SAVE_VIEWS_MUTATION_KEY = ['save-layout-views'] as const;

const normalizeSavedBlockWrapper = <
  T extends { type: string; obj: { blockName?: string; blockVariantZuid?: string; blockVariantVersion?: number; content?: string; templateContent?: string; htmlString?: string; templateHtmlString?: string } }
>(
  element: T,
  options?: { preferLatestBlockVariant?: boolean }
) => {
  if (element.type !== 'block') return element;

  const sources = [
    element.obj.blockName
      ? buildBlockParsley(
          element.obj.blockName,
          element.obj.blockVariantZuid,
          element.obj.blockVariantVersion
        )
      : '',
    element.obj.templateContent,
    element.obj.content,
    element.obj.templateHtmlString,
    element.obj.htmlString
  ];
  const parsed = sources
    .map((value) => parseBlockParsley(value))
    .find((result) => result.blockName || result.variantZuid);

  const blockName = element.obj.blockName || parsed?.blockName || '';
  const variantZuid = element.obj.blockVariantZuid || parsed?.variantZuid || '';
  const variantVersion = options?.preferLatestBlockVariant
    ? null
    : (element.obj.blockVariantVersion ?? parsed?.variantVersion ?? null);
  if (!blockName) return element;

  const parsley = buildBlockParsley(blockName, variantZuid || undefined, variantVersion);
  const html = buildBlockHtml(parsley);

  return {
    ...element,
    obj: {
      ...element.obj,
      blockName,
      blockVariantZuid: variantZuid || undefined,
      blockVariantVersion: variantVersion ?? undefined,
      content: parsley,
      templateContent: parsley,
      htmlString: html,
      templateHtmlString: html
    }
  };
};

export function useIsSavingViews() {
  return useIsMutating({ mutationKey: SAVE_VIEWS_MUTATION_KEY }) > 0;
}

export function useSaveViews() {
  const queryClient = useQueryClient();
  const { currentInstance } = useCurrentInstance();
  const { currentModel } = useCurrentModel();
  const { currentItem } = useCurrentItem();
  const { canvasElements, markSaved, setCanvasElements } = useCanvasElements();
  const { viewJsonZUID, viewZhtmlZUID, setViewFiles } = useMatchingViews();
  const { setVersion, clearVersion, setIsPublished } = useViewVersions();
  const layoutsQuery = useGetlayouts();

  const instanceZuid = currentInstance?.zuid;
  const itemZuid = currentItem?.zuid;
  const isTemplate = currentItem?.kind === 'template';

  const canSave = Boolean(instanceZuid && itemZuid);

  const mutation = useMutation({
    mutationKey: SAVE_VIEWS_MUTATION_KEY,
    mutationFn: async () => {
      if (!instanceZuid || !itemZuid || !currentItem) {
        throw new Error('Select an instance and item before saving.');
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

      if (jsonZuid) {
        await agent.views.updateView(instanceZuid, jsonZuid, jsonCode);
      } else {
        await agent.views.createView(instanceZuid, jsonPath, jsonCode);
      }

      if (zhtmlZuid) {
        await agent.views.updateView(instanceZuid, zhtmlZuid, zhtmlCode);
      } else {
        await agent.views.createView(instanceZuid, zhtmlPath, zhtmlCode);
      }

      const updatedViews = await agent.views.getViews(instanceZuid);
      const updatedMap = new Map(updatedViews.data.map((view) => [view.fileName, view.ZUID]));
      const updatedJsonZuid = updatedMap.get(jsonPath);
      setViewFiles(updatedJsonZuid, updatedMap.get(zhtmlPath));
      setIsPublished(false);

      if (updatedJsonZuid) {
        try {
          const versionData = await fetchViewVersions(instanceZuid, updatedJsonZuid);
          setVersion(versionData);
        } catch {
          clearVersion();
        }
      } else {
        clearVersion();
      }

      await queryClient.invalidateQueries({
        queryKey: ['view-files', instanceZuid, currentModel?.zuid, itemZuid]
      });

      setCanvasElements(
        (items) =>
          items.map((item) =>
            normalizeSavedBlockWrapper(item, { preferLatestBlockVariant: isTemplate })
          ),
        { markDirty: false }
      );
      markSaved();

      return { jsonPath, zhtmlPath };
    },
    onSuccess: () => {
      appToast.success(isTemplate ? 'Starter layout saved' : 'Changes saved');
    },
    onError: (error) => {
      appToast.error(
        'Failed to save changes',
        error instanceof Error ? error.message : 'Please try again.'
      );
    }
  });

  return useMemo(
    () => ({
      save: mutation.mutateAsync,
      canSave,
      isTemplate,
      ...mutation
    }),
    [canSave, isTemplate, mutation]
  );
}
