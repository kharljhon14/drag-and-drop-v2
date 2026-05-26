import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';

import agent from '@/api/agent';
import { setAuthCookie } from '@/lib/utils';
import type { SessionResponse } from '@/types/auth';

export function useVerify(options?: { enabled?: boolean }) {
  const query = useQuery<SessionResponse, Error>({
    queryKey: ['auth'],
    queryFn: () => agent.auth.verify(),
    enabled: options?.enabled ?? true,
    refetchInterval: options?.enabled === false ? false : 1000 * 60 * 10,
    refetchIntervalInBackground: true
  });

  useEffect(() => {
    if (query.data?.meta?.token) {
      setAuthCookie(query.data.meta.token);
    }
  }, [query.data?.meta?.token]);

  return query;
}
