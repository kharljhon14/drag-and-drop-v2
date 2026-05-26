import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import agent from '@/api/agent';
import { appToast } from '@/hooks/use-app-toast';
import type { LayoutsMap } from '@/types/layout';

import { useCurrentInstance } from '../accounts/use-current-instance';
import { usePreviewKey } from '../settings/use-get-preview-key';

const LAYOUTS_VIEW_PATH = '/z/layouts/layouts.json';

export function useSaveLayouts() {
  const queryClient = useQueryClient();
  const { currentInstance } = useCurrentInstance();
  const { previewKey } = usePreviewKey();

  const mutation = useMutation({
    mutationFn: async (layouts: LayoutsMap) => {
      const instanceZuid = currentInstance?.zuid;
      if (!instanceZuid) {
        throw new Error('Missing instance for layouts save.');
      }

      const viewsResponse = await agent.views.getViews(instanceZuid);
      const layoutsView = viewsResponse.data.find((view) => view.fileName === LAYOUTS_VIEW_PATH);
      const code = JSON.stringify(layouts);

      if (layoutsView?.ZUID) {
        await agent.views.updateView(instanceZuid, layoutsView.ZUID, code);
      } else {
        await agent.views.createView(instanceZuid, LAYOUTS_VIEW_PATH, code);
      }

      queryClient.setQueryData(['layouts', currentInstance, previewKey], layouts);
      return layouts;
    },
    onSuccess: () => {
      appToast.success('Layouts saved');
    },
    onError: (error) => {
      appToast.error(
        'Failed to save layouts',
        error instanceof Error ? error.message : 'Please try again.'
      );
    }
  });

  return useMemo(
    () => ({
      save: mutation.mutateAsync,
      ...mutation
    }),
    [mutation]
  );
}
