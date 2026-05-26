import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import agent from '@/api/agent';
import type { ContentItem } from '@/types/item';

interface UpdateItemInput {
  instanceZuid?: string;
  modelZuid?: string;
  itemZuid?: string;
  data: Record<string, unknown>;
}

export function useUpdateItem() {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async ({ instanceZuid, modelZuid, itemZuid, data }: UpdateItemInput) => {
      if (!instanceZuid || !modelZuid || !itemZuid) {
        throw new Error('Missing instance, model, or item information for save.');
      }
      return agent.item.patchItem(instanceZuid, modelZuid, itemZuid, data) as Promise<ContentItem>;
    },
    onSuccess: (_updated, variables) => {
      if (!variables.instanceZuid || !variables.modelZuid) return;
      queryClient.invalidateQueries({
        queryKey: ['block-variants', variables.instanceZuid, variables.modelZuid]
      });
      queryClient.invalidateQueries({
        queryKey: [
          'block-variant-versions',
          variables.instanceZuid,
          variables.modelZuid,
          variables.itemZuid
        ]
      });
      queryClient.invalidateQueries({
        queryKey: ['items', variables.instanceZuid, variables.modelZuid]
      });
      queryClient.invalidateQueries({
        queryKey: ['item', variables.instanceZuid, variables.modelZuid, variables.itemZuid]
      });
      queryClient.invalidateQueries({
        predicate: (query) =>
          Array.isArray(query.queryKey) &&
          query.queryKey[0] === 'parsley-preview' &&
          query.queryKey[3] === variables.itemZuid
      });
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
