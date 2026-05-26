import { useQuery } from '@tanstack/react-query';

import agent from '@/api/agent';
import { getPvlProxyConfig } from '@/lib/pvl-proxy';
import { getAuthToken, safeJsonParse } from '@/lib/utils';
import { getWebengineHost } from '@/lib/webengine';
import type {
  ColumnSlotNode,
  ContentNode,
  DesignColumnsNode,
  LayoutNode,
  LayoutTree
} from '@/types/layout';

import { useCurrentInstance } from '../accounts/use-current-instance';
import { usePreviewKey } from '../settings/use-get-preview-key';

export type PvlFileType = 'json' | 'zhtml' | 'html';

export type FetchPvlQueryParams = Record<string, string | number | boolean | undefined | null>;
export type PvlValuesMap = Record<string, unknown>;

type BuildPvlUrlOptions = {
  randomHash: string;
  filepath: string;
  previewKey: string;
  type: PvlFileType;
  basePath?: string;
  baseHost?: string;
  includePreviewKey?: boolean;
  extraQueryParams?: FetchPvlQueryParams;
};

const buildPvlUrl = ({
  randomHash,
  filepath,
  previewKey,
  type,
  basePath = 'z/pvl',
  baseHost,
  includePreviewKey = true,
  extraQueryParams
}: BuildPvlUrlOptions) => {
  const normalizedBase = basePath.replace(/^\/+|\/+$/g, '');
  const proxyConfig = getPvlProxyConfig();
  const usingProxy = !baseHost && Boolean(proxyConfig?.host);
  const host =
    baseHost ?? proxyConfig?.host ?? `${randomHash}-dev.webengine.zesty.io`;
  const [pathPart, ...queryParts] = filepath.split('?');
  const providedQuery = queryParts.join('?');
  const normalizedPath = pathPart.replace(/^\/+|\/+$/g, '');
  const hasExtension = /\.[^/.]+$/.test(normalizedPath);
  const extension = `.${type}`;
  let combinedPath = normalizedPath || '';

  if (!combinedPath) {
    throw new Error('PVL filepath is empty');
  }

  if (!hasExtension) {
    combinedPath += extension;
  }

  const alreadyHasBase =
    Boolean(normalizedBase) &&
    (normalizedPath === normalizedBase || normalizedPath.startsWith(`${normalizedBase}/`));

  if (normalizedBase && !alreadyHasBase) {
    combinedPath = `${normalizedBase}/${combinedPath}`;
  }

  if (usingProxy && proxyConfig?.path) {
    combinedPath = `${proxyConfig.path}/${combinedPath}`;
  }

  const url = new URL(`https://${host}/${combinedPath}`);

  if (providedQuery) {
    // Preserve query fragments that came through the filepath (e.g. `_bypassError`).
    const providedParams = new URLSearchParams(providedQuery);
    providedParams.forEach((value, key) => {
      url.searchParams.set(key, value);
    });
  }

  if (extraQueryParams) {
    // Merge caller-specified params before appending the preview key.
    Object.entries(extraQueryParams).forEach(([key, value]) => {
      if (value === undefined || value === null) return;
      url.searchParams.set(key, String(value));
    });
  }

  if (includePreviewKey && previewKey) {
    url.searchParams.set('zpw', previewKey);
  }

  if (usingProxy) {
    // Proxy target host is passed explicitly to avoid hard-coding it server-side.
    url.searchParams.set('pvlHost', getWebengineHost(randomHash));
  }

  return url;
};

export async function fetchPvlFile(
  randomHash: string,
  filepath: string,
  previewKey: string,
  type: PvlFileType,
  basePath = 'z/pvl',
  baseHost?: string,
  includePreviewKey = true,
  extraQueryParams?: FetchPvlQueryParams
) {
  const url = buildPvlUrl({
    randomHash,
    filepath,
    previewKey,
    type,
    basePath,
    baseHost,
    includePreviewKey,
    extraQueryParams
  });
  const token = getAuthToken();
  const res: unknown = await agent.blocks.getBlock(url.toString(), {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined
  });

  if (type === 'zhtml' || type === 'html') {
    return typeof res === 'string' ? res : '';
  }

  const payload = safeJsonParse<Record<string, unknown>>(res as string);

  if (!payload || typeof payload !== 'object') {
    throw new Error('Failed to parse layout JSON');
  }

  const layout = buildLayoutTreeFromPayload(payload);
  if (Object.keys(layout).length === 0) {
    throw new Error('Failed to parse layout JSON');
  }

  const values = extractValuesFromPayload(payload);
  applyPvlValuesToLayout(layout, values);

  return layout;
}

export async function fetchPvlValues(
  randomHash: string,
  filepath: string,
  previewKey: string,
  type: PvlFileType,
  basePath = 'z/pvl',
  baseHost?: string,
  includePreviewKey = true,
  extraQueryParams?: FetchPvlQueryParams
) {
  const url = buildPvlUrl({
    randomHash,
    filepath,
    previewKey,
    type,
    basePath,
    baseHost,
    includePreviewKey,
    extraQueryParams
  });
  const token = getAuthToken();
  const res: unknown = await agent.blocks.getBlock(url.toString(), {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined
  });

  const payload = safeJsonParse<Record<string, unknown>>(res as string);
  if (!payload || typeof payload !== 'object') {
    throw new Error('Failed to parse layout JSON');
  }

  return extractValuesFromPayload(payload);
}

export function useGetPvlFile(filepath?: string, type: PvlFileType = 'json') {
  const { previewKey } = usePreviewKey();
  const { currentInstance } = useCurrentInstance();

  const query = useQuery({
    enabled: Boolean(!!filepath && !!previewKey && !!currentInstance?.randomHash),
    queryKey: [filepath, previewKey, currentInstance?.randomHash, type],
    queryFn: () =>
      fetchPvlFile(currentInstance!.randomHash, filepath!, previewKey!, type)
  });

  return query;
}

function buildLayoutTreeFromPayload(payload: Record<string, unknown>): LayoutTree {
  const layout = extractLayoutNodes(payload);
  if (Object.keys(layout).length > 0) {
    return layout;
  }

  const nested = payload.data;
  if (nested && typeof nested === 'object') {
    return extractLayoutNodes(nested as Record<string, unknown>);
  }

  return {};
}

function extractLayoutNodes(payload: Record<string, unknown>): LayoutTree {
  const layout: LayoutTree = {};

  for (const [key, value] of Object.entries(payload)) {
    if (key === 'values' || key.startsWith('_')) continue;
    if (isLayoutNode(value)) {
      layout[key] = value;
    }
  }

  return layout;
}

function extractValuesFromPayload(payload: Record<string, unknown>): PvlValuesMap | undefined {
  const candidate = payload.values;
  if (candidate && typeof candidate === 'object') {
    return candidate as PvlValuesMap;
  }

  const nested = payload.data;
  if (nested && typeof nested === 'object') {
    const nestedValues = (nested as Record<string, unknown>).values;
    if (nestedValues && typeof nestedValues === 'object') {
      return nestedValues as PvlValuesMap;
    }
  }

  return undefined;
}

export function applyPvlValuesToLayout(layout: LayoutTree, values?: PvlValuesMap) {
  if (!values || Object.keys(values).length === 0) return;

  const traverse = (node: LayoutNode | ContentNode | DesignColumnsNode | ColumnSlotNode) => {
    if (!node) return;

    if (isContentNode(node)) {
      applyValueToContentNode(node, values);
    }

    const childEntries =
      'children' in node && node.children ? Object.values(node.children) : [];
    for (const child of childEntries) {
      traverse(child);
    }
  };

  Object.values(layout).forEach((node) => traverse(node));
}

function applyValueToContentNode(node: ContentNode, values: PvlValuesMap) {
  if (!node.fullName) return;

  const rawValue = values[node.fullName];
  if (rawValue === undefined) return;

  const content = resolvePvlValue(rawValue, ['content', 'value']);
  if (content !== undefined) {
    node.content = content;
  }

  const html = resolvePvlValue(rawValue, ['html']);
  if (html !== undefined) {
    node.html = html;
  }
}

function resolvePvlValue(raw: unknown, keys: string[]): string | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw === 'string') return raw;
  if (typeof raw === 'number' || typeof raw === 'boolean') return String(raw);
  if (Array.isArray(raw)) return raw.map(String).join(', ');

  if (typeof raw === 'object') {
    for (const key of keys) {
      if (key in raw) {
        const entry = (raw as Record<string, unknown>)[key];
        if (typeof entry === 'string') return entry;
        if (typeof entry === 'number' || typeof entry === 'boolean') return String(entry);
        if (Array.isArray(entry)) return entry.map(String).join(', ');
      }
    }
  }

  return undefined;
}

function isContentNode(
  node: LayoutNode | ContentNode | DesignColumnsNode | ColumnSlotNode
): node is ContentNode {
  return (
    'primarytype' in node &&
    (node as ContentNode).primarytype === 'content'
  );
}

function isLayoutNode(value: unknown): value is LayoutNode {
  return (
    typeof value === 'object' &&
    value !== null &&
    'name' in value &&
    'html' in value &&
    typeof (value as LayoutNode).name === 'string' &&
    typeof (value as LayoutNode).html === 'string'
  );
}
