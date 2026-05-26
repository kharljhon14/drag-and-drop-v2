import { useCallback, useEffect, useRef } from 'react';

export function useDebouncedCallback<Args extends unknown[]>(
  callback: (...args: Args) => void,
  delayMs = 150
) {
  const callbackRef = useRef(callback);
  const timeoutRef = useRef<number | null>(null);
  const lastArgsRef = useRef<Args | null>(null);

  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  const cancel = useCallback(() => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    lastArgsRef.current = null;
  }, []);

  const flush = useCallback(() => {
    if (!lastArgsRef.current) return;
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    callbackRef.current(...lastArgsRef.current);
    lastArgsRef.current = null;
  }, []);

  const run = useCallback(
    (...args: Args) => {
      lastArgsRef.current = args;
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
      }
      timeoutRef.current = window.setTimeout(() => {
        flush();
      }, delayMs);
    },
    [delayMs, flush]
  );

  useEffect(() => cancel, [cancel]);

  return { run, flush, cancel };
}
