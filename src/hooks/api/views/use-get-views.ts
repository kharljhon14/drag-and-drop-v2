import { useQuery } from '@tanstack/react-query';

import agent from '@/api/agent';

import { useCurrentInstance } from '../accounts/use-current-instance';

export function useGetViews() {
  const { currentInstance } = useCurrentInstance();

  const query = useQuery({
    enabled: Boolean(currentInstance?.zuid),
    queryKey: ['view-files', currentInstance?.zuid],
    queryFn: () => agent.views.getViews(currentInstance?.zuid),
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 30,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: false
  });

  return query;
}
