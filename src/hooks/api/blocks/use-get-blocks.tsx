import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef } from 'react';

import agent from '@/api/agent';
import type { DataElement } from '@/const';
import { buildBlockHtml, buildBlockParsley } from '@/lib/block-variants';
import type { Model } from '@/types/model';

import { useCurrentInstance } from '../accounts/use-current-instance';
import { usePreviewKey } from '../settings/use-get-preview-key';

const BLOCK_PLACEHOLDER_SRC = '/images/blockPlaceholder.png';
const BLOCK_PREVIEW_HYDRATION_BATCH_SIZE = 4;

const toBlockIcon = (label: string, ogImage?: string | null) =>
  ogImage ? (
    <div className="h-20 w-20 rounded-lg border border-border/70 bg-background shadow-sm overflow-hidden">
      <img
        src={ogImage}
        alt={`${label} preview`}
        className="h-full w-full object-contain"
        loading="lazy"
      />
    </div>
  ) : (
    <div className="h-20 w-20 rounded-lg border border-border/70 bg-background shadow-sm overflow-hidden">
      <img
        src={BLOCK_PLACEHOLDER_SRC}
        alt={`${label} placeholder`}
        className="h-full w-full object-contain"
        loading="lazy"
      />
    </div>
  );

const toBlockElement = (
  model: Model,
  variantZuid?: string,
  ogImage?: string | null
): DataElement => {
  const previewImage = ogImage || BLOCK_PLACEHOLDER_SRC;
  const parsley = buildBlockParsley(model.name, variantZuid);
  const html = buildBlockHtml(parsley);

  return {
    id: model.ZUID,
    name: model.label || model.name,
    type: 'block',
    primarytype: 'content',
    icon: toBlockIcon(model.label || model.name, ogImage),
    obj: {
      description: model.description ?? '',
      draggable: true,
      html: <div dangerouslySetInnerHTML={{ __html: html }} />,
      htmlString: html,
      templateHtmlString: html,
      name: model.name,
      type: 'block',
      content: parsley,
      templateContent: parsley,
      previewImage,
      modelZuid: model.ZUID,
      blockName: model.name,
      blockVariantZuid: variantZuid
    }
  };
};

export function useGetBlocks() {
  const { currentInstance } = useCurrentInstance();
  const { previewKey } = usePreviewKey();
  const queryClient = useQueryClient();
  const hydrationScopeRef = useRef('');
  const attemptedPreviewFetchesRef = useRef(new Set<string>());
  const queryKey = useMemo(
    () => ['blocks', currentInstance?.zuid, currentInstance?.randomHash, previewKey] as const,
    [currentInstance?.randomHash, currentInstance?.zuid, previewKey]
  );

  const query = useQuery({
    enabled: !!currentInstance?.zuid && !!currentInstance?.randomHash && !!previewKey,
    queryKey,
    queryFn: async () => {
      const instanceZuid = currentInstance?.zuid;
      const randomHash = currentInstance?.randomHash;
      if (!instanceZuid || !randomHash || !previewKey) return [];

      const [blocksResponse] = await Promise.all([
        agent.model.getModelsByType(instanceZuid, 'block')
      ]);

      const blockModels = blocksResponse.data ?? [];
      return blockModels.map((model) => toBlockElement(model));
    },
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 30,
    refetchOnWindowFocus: false,
    refetchOnMount: false
  });

  useEffect(() => {
    const scope = `${currentInstance?.zuid ?? ''}:${currentInstance?.randomHash ?? ''}:${previewKey ?? ''}`;
    if (hydrationScopeRef.current === scope) return;
    hydrationScopeRef.current = scope;
    attemptedPreviewFetchesRef.current.clear();
  }, [currentInstance?.randomHash, currentInstance?.zuid, previewKey]);

  useEffect(() => {
    const instanceZuid = currentInstance?.zuid;
    if (!instanceZuid || !query.data || query.data.length === 0) return;

    const pendingModels = query.data
      .map((block) => block.obj.modelZuid)
      .filter((modelZuid): modelZuid is string => Boolean(modelZuid))
      .filter((modelZuid) => !attemptedPreviewFetchesRef.current.has(modelZuid));
    if (pendingModels.length === 0) return;

    pendingModels.forEach((modelZuid) => {
      attemptedPreviewFetchesRef.current.add(modelZuid);
    });

    let cancelled = false;

    const hydratePreview = async (modelZuid: string) => {
      try {
        const itemsResponse = await agent.item.getItems(instanceZuid, modelZuid, 100);
        if (cancelled) return;

        const items = itemsResponse.data ?? [];
        const sorted = items
          .slice()
          .sort(
            (a, b) =>
              new Date(b.web?.updatedAt ?? b.meta?.updatedAt ?? 0).getTime() -
              new Date(a.web?.updatedAt ?? a.meta?.updatedAt ?? 0).getTime()
          );
        const ogImage = sorted[0]?.data?.og_image ?? null;
        if (!ogImage) return;

        queryClient.setQueryData(queryKey, (previous: DataElement[] | undefined) =>
          previous?.map((block) =>
            block.id === modelZuid
              ? {
                  ...block,
                  icon: toBlockIcon(block.name, ogImage),
                  obj: {
                    ...block.obj,
                    previewImage: ogImage
                  }
                }
              : block
          ) ?? previous
        );
      } catch {
        // Ignore preview hydration failures and keep the placeholder.
      }
    };

    const hydrateInBackground = async () => {
      for (let index = 0; index < pendingModels.length; index += BLOCK_PREVIEW_HYDRATION_BATCH_SIZE) {
        const batch = pendingModels.slice(index, index + BLOCK_PREVIEW_HYDRATION_BATCH_SIZE);
        await Promise.allSettled(batch.map((modelZuid) => hydratePreview(modelZuid)));
        if (cancelled) return;
      }
    };

    void hydrateInBackground();

    return () => {
      cancelled = true;
    };
  }, [currentInstance?.zuid, query.data, queryClient, queryKey]);

  return query;
}
