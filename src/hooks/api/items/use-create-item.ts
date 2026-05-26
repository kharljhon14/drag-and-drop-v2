import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import agent from '@/api/agent';
import type { ContentItem } from '@/types/item';

import { useCurrentInstance } from '../accounts/use-current-instance';

interface CreateItemInput {
  modelZuid?: string;
  data?: Record<string, unknown>;
  meta?: Record<string, unknown>;
  web?: Record<string, unknown>;
}

export function useCreateItem() {
  const queryClient = useQueryClient();
  const { currentInstance } = useCurrentInstance();

  const mutation = useMutation({
    mutationFn: async ({ modelZuid, data, meta, web }: CreateItemInput) => {
      if (!currentInstance?.zuid || !modelZuid) {
        throw new Error('Missing instance or model for item creation.');
      }
      return agent.item.createItem(currentInstance.zuid, modelZuid, {
        data: data ?? {},
        meta,
        web
      }) as Promise<ContentItem>;
    },
    onSuccess: (_created, variables) => {
      if (!variables.modelZuid) return;
      queryClient.invalidateQueries({
        queryKey: ['block-variants', currentInstance?.zuid, variables.modelZuid]
      });
      queryClient.invalidateQueries({
        queryKey: ['items', currentInstance?.zuid, variables.modelZuid]
      });
    }
  });

  return useMemo(
    () => ({
      create: mutation.mutateAsync,
      ...mutation
    }),
    [mutation]
  );
}
