export const PROPERTY_MODEL_ZUIDS = {
  territory: '6-deab97cfd9-wb5km4',
  division: '6-acb19a94bd-4q8ftj',
  location: '6-b4c9aba69c-h2nqvm'
} as const;

export type PropertyScope = keyof typeof PROPERTY_MODEL_ZUIDS;

export const getScopeForModelZuid = (modelZuid?: string | null): PropertyScope | null => {
  if (!modelZuid) return null;
  const entry = Object.entries(PROPERTY_MODEL_ZUIDS).find(([, value]) => value === modelZuid);
  return (entry?.[0] as PropertyScope | undefined) ?? null;
};
