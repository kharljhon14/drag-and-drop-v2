import { useQuery } from '@tanstack/react-query';

import agent from '@/api/agent';

export function useGetInstances() {
  const query = useQuery({
    queryKey: ['instances'],
    queryFn: () => agent.account.getInstances(),
    staleTime: 1000 * 60 * 10,
    gcTime: 1000 * 60 * 30,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: false
  });

  return query;
}
