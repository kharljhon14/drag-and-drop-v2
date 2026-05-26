import { useQuery } from '@tanstack/react-query';

import agent from '@/api/agent';

import { useCurrentInstance } from '../accounts/use-current-instance';

export function useGetHeadtags() {
  const { currentInstance } = useCurrentInstance();

  const query = useQuery({
    enabled: !!currentInstance?.zuid,
    queryKey: ['headtags', currentInstance?.zuid],
    queryFn: () => agent.instance.getHeadtags(currentInstance?.zuid)
  });

  return query;
}
