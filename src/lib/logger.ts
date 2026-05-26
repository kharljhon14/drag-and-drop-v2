const env = (import.meta as ImportMeta & { env?: { DEV?: boolean } }).env;
const isDev = Boolean(env?.DEV);

export const logDebug = (...args: unknown[]) => {
  if (!isDev) return;
  console.debug(...args);
};

export const logWarn = (...args: unknown[]) => {
  if (!isDev) return;
  console.warn(...args);
};

export const logError = (...args: unknown[]) => {
  console.error(...args);
};
