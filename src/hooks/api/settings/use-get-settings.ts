import { useQuery } from '@tanstack/react-query';

import agent from '@/api/agent';

import { useCurrentInstance } from '../accounts/use-current-instance';

export function useGetSettings() {
  const { currentInstance } = useCurrentInstance();

  const query = useQuery({
    enabled: !!currentInstance?.zuid,
    queryKey: ['settings', currentInstance?.zuid],
    queryFn: () => agent.settings.getSettings(currentInstance?.zuid)
  });

  return query;
}
