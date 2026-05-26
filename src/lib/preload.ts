import { logDebug } from './logger';

const inflight = new Map<string, Promise<unknown>>();

export const preloadOnce = <T>(key: string, fetcher: () => Promise<T>): Promise<T> => {
  const existing = inflight.get(key) as Promise<T> | undefined;
  if (existing) return existing;
  const promise = fetcher()
    .catch((error) => {
      inflight.delete(key);
      throw error;
    })
    .then((value) => {
      inflight.set(key, Promise.resolve(value));
      return value;
    });
  inflight.set(key, promise);
  return promise;
};

export const logPreloadTiming = (label: string, start: number) => {
  const duration = Math.round(performance.now() - start);
  logDebug(`[preload] ${label} ${duration}ms`);
};
