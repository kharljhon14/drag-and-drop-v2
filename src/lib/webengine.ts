const env = (import.meta as ImportMeta & { env?: Record<string, string> }).env;
const webengineSuffix = env?.VITE_WEBENGINE ?? '-dev.webengine.zesty.io';
const webengineProto = env?.VITE_WEBENGINE_PROTO ?? 'https://';

export const getWebengineHost = (randomHash?: string) =>
  randomHash ? `${randomHash}${webengineSuffix}` : '';

export const getWebengineUrl = (randomHash?: string, path = '') =>
  randomHash ? `${webengineProto}${randomHash}${webengineSuffix}${path}` : '';

export const getWebengineAssetUrl = (
  randomHash?: string,
  asset: 'css' | 'js' = 'css',
  previewKey?: string
) => {
  if (!randomHash) return '';
  const keyParam = previewKey ? `?zpw=${previewKey}` : '';
  return `${webengineProto}${randomHash}${webengineSuffix}/site.${asset}${keyParam}`;
};

export const getWebenginePvlUrl = (randomHash?: string, previewKey?: string) => {
  if (!randomHash) return '';
  const keyParam = previewKey ? `?zpw=${previewKey}` : '';
  return `${webengineProto}${randomHash}${webengineSuffix}/-/pvl/${keyParam}`;
};

export const getWebengineStyleVariablesUrl = (randomHash?: string, previewKey?: string) => {
  if (!randomHash) return '';
  const url = new URL(`${webengineProto}${randomHash}${webengineSuffix}/-/headless/style-variables.json`);
  if (previewKey) {
    url.searchParams.set('zpw', previewKey);
  }
  return url.toString();
};
