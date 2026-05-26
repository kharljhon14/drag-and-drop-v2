import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { PropsWithChildren } from 'react';
import { useEffect } from 'react';

import { fetchMediaElements, MEDIA_BIN_ZUID } from '@/hooks/api/media/use-get-media-elements';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      gcTime: 10 * 60 * 1000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      refetchOnMount: false,
      retry: 1
    }
  }
});
export default function Providers({ children }: PropsWithChildren) {
  useEffect(() => {
    queryClient.prefetchQuery({
      queryKey: ['media-files', MEDIA_BIN_ZUID],
      queryFn: fetchMediaElements
    });
  }, []);

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
