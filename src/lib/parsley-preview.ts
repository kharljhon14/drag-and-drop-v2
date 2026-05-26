import { getPvlProxyConfig } from '@/lib/pvl-proxy';
import { getAuthToken } from '@/lib/utils';
import { getWebengineHost } from '@/lib/webengine';

export class ParsleyPreviewRequestError extends Error {
  status: number;

  statusText: string;

  responseText: string;

  constructor(status: number, statusText: string, responseText: string) {
    super('Failed to preview parsley content');
    this.name = 'ParsleyPreviewRequestError';
    this.status = status;
    this.statusText = statusText;
    this.responseText = responseText;
  }
}

export const buildParsleyPreviewUrl = (randomHash: string, previewKey?: string) => {
  const proxyConfig = getPvlProxyConfig();
  const usingProxy = Boolean(proxyConfig?.host);
  const basePath = proxyConfig?.path ? `${proxyConfig.path}/-/pvl/` : '-/pvl/';
  const base = usingProxy
    ? `https://${proxyConfig?.host}/${basePath}`
    : `https://${randomHash}-dev.webengine.zesty.io/-/pvl/`;
  const url = new URL(base);
  if (previewKey) url.searchParams.set('zpw', previewKey);
  if (usingProxy) {
    url.searchParams.set('pvlHost', getWebengineHost(randomHash));
  }
  return url.toString();
};

export const buildParsleyPreviewKey = (
  randomHash?: string,
  previewKey?: string,
  itemZuid?: string,
  parsley?: string
) => ['parsley-preview', randomHash ?? '', previewKey ?? '', itemZuid ?? '', parsley ?? ''];

export const fetchParsleyPreview = async (
  parsley: string,
  randomHash: string,
  previewKey?: string,
  itemZuid?: string
) => {
  const url = buildParsleyPreviewUrl(randomHash, previewKey);
  const formData = new FormData();
  formData.append('parsley', parsley);
  if (itemZuid) formData.append('zuid', itemZuid);

  const token = getAuthToken();
  const response = await fetch(url, {
    method: 'POST',
    body: formData,
    cache: 'no-store',
    headers: token ? { Authorization: `Bearer ${token}` } : undefined
  });
  if (!response.ok) {
    const responseText = await response.text().catch(() => '');
    throw new ParsleyPreviewRequestError(response.status, response.statusText, responseText);
  }

  return response.text();
};
