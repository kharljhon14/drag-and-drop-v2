const env = (import.meta as ImportMeta & { env?: Record<string, string> }).env;

export const getPvlProxyConfig = () => {
  const host = env?.VITE_PVL_PROXY_HOST;
  if (!host) return null;
  const path = (env?.VITE_PVL_PROXY_PATH ?? '').replace(/^\/+|\/+$/g, '');
  return { host, path };
};
