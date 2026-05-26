export const buildBlockParsley = (
  blockName: string,
  variantZuid?: string,
  variantVersion?: number | null
) => {
  const params = new URLSearchParams();
  if (variantZuid) params.set('variant', variantZuid);
  if (typeof variantVersion === 'number' && Number.isFinite(variantVersion)) {
    params.set('version', String(variantVersion));
  }
  const query = params.toString();
  const suffix = query ? `?${query}` : '';
  return `{{block('/-/block/${blockName}.html${suffix}')}}`;
};

export const buildBlockHtml = (parsley: string) => `<div>${parsley}</div>`;

export const parseBlockParsley = (value?: string) => {
  if (!value) return { blockName: '', variantZuid: '', variantVersion: null };
  const match = value.match(/block\(['"]\/-\/block\/([^'"]+)\.html(?:\?([^'"]+))?['"]\)/);
  const params = new URLSearchParams(match?.[2] ?? '');
  const versionValue = Number.parseInt(params.get('version') ?? '', 10);
  return {
    blockName: match?.[1] ?? '',
    variantZuid: params.get('variant') ?? '',
    variantVersion: Number.isNaN(versionValue) ? null : versionValue
  };
};
