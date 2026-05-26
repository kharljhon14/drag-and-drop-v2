import { useQuery } from '@tanstack/react-query';

import { getWebengineStyleVariablesUrl } from '@/lib/webengine';

import { useCurrentInstance } from '../accounts/use-current-instance';
import { usePreviewKey } from './use-get-preview-key';

interface RawStyleVariable {
  name?: unknown;
  value?: unknown;
  label?: unknown;
  type?: unknown;
  zuid?: unknown;
}

export interface StyleVariableColorOption {
  name: string;
  label: string;
  value: string;
  zuid: string;
}

const normalizeColor = (value: string) => value.trim().toLowerCase();

export function useStyleVariableColors() {
  const { currentInstance } = useCurrentInstance();
  const { previewKey } = usePreviewKey();
  const randomHash = currentInstance?.randomHash;

  return useQuery<StyleVariableColorOption[]>({
    enabled: Boolean(randomHash && previewKey),
    queryKey: ['style-variable-colors', randomHash, previewKey],
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    queryFn: async ({ signal }) => {
      const url = getWebengineStyleVariablesUrl(randomHash, previewKey);
      if (!url) return [];

      const response = await fetch(url, { signal, cache: 'no-store' });
      if (!response.ok) {
        throw new Error(`Failed to load style variables (${response.status})`);
      }

      const payload = (await response.json()) as unknown;
      if (!Array.isArray(payload)) return [];

      const seen = new Set<string>();
      const options: StyleVariableColorOption[] = [];

      payload.forEach((item) => {
        const record = item as RawStyleVariable;
        if (record.type !== 'color') return;
        if (typeof record.value !== 'string') return;

        const value = normalizeColor(record.value);
        if (!value) return;

        const key = `${record.name ?? ''}:${value}`;
        if (seen.has(key)) return;
        seen.add(key);

        options.push({
          name: typeof record.name === 'string' ? record.name : value,
          label: typeof record.label === 'string' && record.label.trim() ? record.label : value,
          value,
          zuid: typeof record.zuid === 'string' ? record.zuid : ''
        });
      });

      return options;
    }
  });
}
