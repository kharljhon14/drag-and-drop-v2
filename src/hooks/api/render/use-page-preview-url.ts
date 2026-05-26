import { useMemo } from 'react';

import { getWebengineUrl } from '@/lib/webengine';

import { useCurrentInstance } from '../accounts/use-current-instance';
import { useCurrentItem } from '../items/use-current-item';
import { usePreviewKey } from '../settings/use-get-preview-key';

export function usePagePreviewUrl() {
  const { currentInstance } = useCurrentInstance();
  const { currentItem } = useCurrentItem();
  const { previewKey } = usePreviewKey();

  return useMemo(() => {
    if (!currentInstance?.randomHash || !currentItem?.path) return '';

    const baseUrl = getWebengineUrl(currentInstance.randomHash, '/');
    if (!baseUrl) return '';

    try {
      const url = new URL(currentItem.path, baseUrl);
      if (previewKey) {
        url.searchParams.set('zpw', previewKey);
      }
      return url.toString();
    } catch {
      const path = currentItem.path.startsWith('/') ? currentItem.path : `/${currentItem.path}`;
      const keyParam = previewKey ? `?zpw=${previewKey}` : '';
      return `${baseUrl.replace(/\/$/, '')}${path}${keyParam}`;
    }
  }, [currentInstance?.randomHash, currentItem?.path, previewKey]);
}
