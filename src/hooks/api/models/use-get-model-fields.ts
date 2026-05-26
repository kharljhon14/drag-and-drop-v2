import { useQuery } from '@tanstack/react-query';

import agent from '@/api/agent';

export function useGetModelFields(instanceZUID?: string, modelZUID?: string) {
  return useQuery({
    enabled: Boolean(instanceZUID && modelZUID),
    queryKey: ['model-fields', instanceZUID, modelZUID],
    queryFn: () => agent.model.getModelFields(instanceZUID, modelZUID),
    staleTime: 1000 * 60 * 10,
    gcTime: 1000 * 60 * 30,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: false
  });
}
