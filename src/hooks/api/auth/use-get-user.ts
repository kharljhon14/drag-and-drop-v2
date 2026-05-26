import { useQuery } from '@tanstack/react-query';

import agent from '@/api/agent';

import { useVerify } from './use-verify';

export function useGetUser() {
  const sessionQuery = useVerify();

  const query = useQuery({
    enabled: sessionQuery.isSuccess,
    queryKey: ['auth', sessionQuery.data?.meta.userZuid],
    queryFn: () => agent.auth.getUser(sessionQuery.data?.meta.userZuid)
  });

  return query;
}
