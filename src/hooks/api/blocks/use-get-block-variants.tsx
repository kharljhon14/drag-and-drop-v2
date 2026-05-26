import { useQuery } from '@tanstack/react-query';

import agent from '@/api/agent';

import { useCurrentInstance } from '../accounts/use-current-instance';

export function useGetBlockVariants(modelZuid?: string) {
  const { currentInstance } = useCurrentInstance();

  return useQuery({
    enabled: Boolean(currentInstance?.zuid && modelZuid),
    queryKey: ['block-variants', currentInstance?.zuid, modelZuid],
    queryFn: async () => {
      if (!currentInstance?.zuid || !modelZuid) return [];
      const response = await agent.item.getItems(currentInstance.zuid, modelZuid, 5000);
      return response.data ?? [];
    },
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 30,
    refetchOnWindowFocus: false,
    refetchOnMount: false
  });
}
