import { useQuery } from '@tanstack/react-query';

import agent from '@/api/agent';

export function useGetModels(currentInstance?: string) {
  const query = useQuery({
    enabled: !!currentInstance,
    queryKey: ['models', currentInstance],
    queryFn: () => agent.model.getModels(currentInstance),
    staleTime: 1000 * 60 * 10,
    gcTime: 1000 * 60 * 30,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: false
  });

  return query;
}
