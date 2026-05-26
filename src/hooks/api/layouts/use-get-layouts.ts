import { useQuery } from '@tanstack/react-query';

import agent from '@/api/agent';
import { DEFAULT_LAYOUTS } from '@/lib/default-layouts';
import { logWarn } from '@/lib/logger';
import { safeJsonParse } from '@/lib/utils';
import type { LayoutsMap } from '@/types/layout';

import { useCurrentInstance } from '../accounts/use-current-instance';
import { usePreviewKey } from '../settings/use-get-preview-key';

export function useGetlayouts() {
  const { currentInstance } = useCurrentInstance();
  const { previewKey } = usePreviewKey();

  const withDefaults = (layouts: LayoutsMap): LayoutsMap => ({
    ...DEFAULT_LAYOUTS,
    ...layouts
  });

  const query = useQuery({
    enabled: Boolean(!!currentInstance?.randomHash && !!previewKey),
    queryKey: ['layouts', currentInstance, previewKey],
    queryFn: async () => {
      const url = `https://${currentInstance?.randomHash}-dev.webengine.zesty.io/z/layouts/layouts.json?zpw=${previewKey}`;
      try {
        const data = await agent.generic.get<LayoutsMap | string>(url);

        if (typeof data === 'string') {
          const parsed = safeJsonParse<LayoutsMap>(data);
          if (!parsed) {
            throw new Error('Failed to parse layouts response');
          }
          return withDefaults(parsed);
        }

        return withDefaults(data);
      } catch (error) {
        if (currentInstance?.zuid) {
          try {
            await agent.views.createView(
              currentInstance.zuid,
              '/z/layouts/layouts.json',
              JSON.stringify(DEFAULT_LAYOUTS)
            );
          } catch (createError) {
            logWarn('Failed to create default layouts.json', createError);
          }
        } else {
          logWarn('Missing instance; using default layouts fallback.', error);
        }
        return withDefaults(DEFAULT_LAYOUTS);
      }
    }
  });

  return query;
}
