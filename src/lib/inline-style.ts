import type { CSSProperties } from 'react';

const toCamelCase = (value: string) => value.replace(/-([a-z])/g, (_, char) => char.toUpperCase());

export function parseInlineStyle(input: string): CSSProperties {
  const style: CSSProperties = {};

  if (!input.trim()) {
    return style;
  }

  for (const chunk of input.split(';')) {
    const [rawKey, ...rawValue] = chunk.split(':');
    const value = rawValue.join(':').trim();
    const key = rawKey?.trim();

    if (!key || !value) {
      continue;
    }

    const normalizedKey = key.startsWith('--') ? key : toCamelCase(key);
    (style as Record<string, string>)[normalizedKey] = value;
  }

  return style;
}
