export const buildColumnKey = (
  elementId: string,
  width: string | number | undefined,
  name: string,
  index: number
) => `${elementId}-${String(width ?? '1')}:${name}:${index}`;

export const isColumnKey = (value: string) => {
  const lastColon = value.lastIndexOf(':');
  if (lastColon === -1) return false;
  const indexPart = value.slice(lastColon + 1);
  if (!/^\d+$/.test(indexPart)) return false;
  const beforeIndex = value.slice(0, lastColon);
  return beforeIndex.includes('-') && beforeIndex.includes(':');
};
