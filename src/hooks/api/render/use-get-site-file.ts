import { useQuery } from '@tanstack/react-query';

import agent from '@/api/agent';

import { useCurrentInstance } from '../accounts/use-current-instance';
import { usePreviewKey } from '../settings/use-get-preview-key';

export function useGetSiteFile(file: 'css' | 'js') {
  const { previewKey } = usePreviewKey();
  const { currentInstance } = useCurrentInstance();

  const query = useQuery({
    enabled: Boolean(!!currentInstance?.randomHash && !!previewKey),
    queryKey: [currentInstance?.randomHash, previewKey, file],
    queryFn: () =>
      agent.instance.getSiteFile(
        `https://${currentInstance?.randomHash}-dev.webengine.zesty.io/site.${file}?zpw=${previewKey}`
      )
  });

  return query;
}
