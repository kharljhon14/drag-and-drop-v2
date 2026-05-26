import { useQuery } from '@tanstack/react-query';

import { buildParsleyPreviewKey, fetchParsleyPreview } from '@/lib/parsley-preview';

import { useCurrentInstance } from '../accounts/use-current-instance';
import { useCurrentItem } from '../items/use-current-item';
import { usePreviewKey } from '../settings/use-get-preview-key';

interface Options {
  enabled?: boolean;
  itemZuid?: string;
}

export const useParsleyPreview = (parsley?: string, options: Options = {}) => {
  const { currentInstance } = useCurrentInstance();
  const { previewKey } = usePreviewKey();
  const { currentItem } = useCurrentItem();

  const itemZuid = options.itemZuid ?? currentItem?.zuid;
  const enabled =
    Boolean(options.enabled ?? true) && Boolean(parsley && currentInstance?.randomHash);

  return useQuery({
    enabled,
    queryKey: buildParsleyPreviewKey(
      currentInstance?.randomHash,
      previewKey,
      itemZuid,
      parsley
    ),
    queryFn: () =>
      fetchParsleyPreview(parsley!, currentInstance!.randomHash, previewKey, itemZuid),
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 30,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnMount: false
  });
};
