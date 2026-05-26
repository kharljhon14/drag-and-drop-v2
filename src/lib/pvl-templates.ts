import { getScopeForModelZuid, PROPERTY_MODEL_ZUIDS } from '@/lib/property-models';
import { safeJsonParse } from '@/lib/utils';
import type { ViewFile } from '@/types/view';

export const TEMPLATE_ROOT_PATH = '/z/pvl/templates';
export const TEMPLATE_META_PATH = '/z/pvl/templates-meta.json';
export const TEMPLATE_SELECTION_STORAGE_KEY = 'tsa:territoryTemplatePath';
export const SELECTED_PROPERTY_STORAGE_KEY = 'tsa:lastItemListSearch';
const LEGACY_TERRITORY_TOKEN_PREFIX = 'territory:';

export type TemplateModelScope = 'territory' | 'division' | 'location';

export interface TemplateMeta {
  zuid: string;
  name: string;
  thumbnail: string;
  availableToModels: string[];
  availableToModelNames?: Record<string, string>;
}

export interface TemplateEntry {
  basePath: string;
  zuid: string;
  modelZuid: string;
  templateKey: string;
  name: string;
  meta?: TemplateMeta;
  jsonView?: ViewFile;
  zhtmlView?: ViewFile;
}

export type TemplateFileKind = 'json' | 'zhtml' | 'meta';

export const normalizeTemplateKey = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);

export const formatTemplateName = (templateKey: string) => {
  const normalized = templateKey.trim().replace(/[-_]+/g, ' ');
  return normalized
    .split(/\s+/)
    .filter(Boolean)
    .map((token) => token.charAt(0).toUpperCase() + token.slice(1))
    .join(' ');
};

export const buildTemplateBasePath = (templateZuid: string) =>
  `${TEMPLATE_ROOT_PATH}/${templateZuid}`;

export const buildTemplateFilePath = (basePath: string, kind: TemplateFileKind) => {
  if (kind === 'meta') return TEMPLATE_META_PATH;
  return `${basePath}.${kind}`;
};

export const getTemplateTerritoryZuid = (entry: Pick<TemplateEntry, 'meta'>) => {
  const directTerritoryZuid = String(
    ((entry.meta as TemplateMeta & { territoryZuid?: string } | undefined)?.territoryZuid ?? '')
  ).trim();
  if (directTerritoryZuid) {
    return directTerritoryZuid;
  }

  const token = (entry.meta?.availableToModels ?? []).find((value) =>
    value.startsWith(LEGACY_TERRITORY_TOKEN_PREFIX)
  );
  return token ? token.slice(LEGACY_TERRITORY_TOKEN_PREFIX.length).trim() : '';
};

const getTemplateModelZuids = (entry: Pick<TemplateEntry, 'meta' | 'modelZuid'>) => {
  const modelZuids = (entry.meta?.availableToModels ?? [])
    .map((value) => value.trim())
    .filter((value) => Boolean(value) && !value.startsWith(LEGACY_TERRITORY_TOKEN_PREFIX));

  if (modelZuids.length > 0) {
    return Array.from(new Set(modelZuids));
  }

  const fallback = entry.modelZuid.trim();
  return fallback ? [fallback] : [];
};

export const getTemplateZuidFromBasePath = (basePath: string) => {
  const prefix = `${TEMPLATE_ROOT_PATH}/`;
  if (!basePath.startsWith(prefix)) return '';
  const templateZuid = basePath.slice(prefix.length).trim();
  if (!templateZuid || templateZuid.includes('/')) return '';
  return templateZuid;
};

export const parseTemplateFilePath = (fileName: string) => {
  const prefix = `${TEMPLATE_ROOT_PATH}/`;
  if (!fileName.startsWith(prefix)) return null;

  const fileSegment = fileName.slice(prefix.length);
  if (!fileSegment || fileSegment.includes('/')) return null;

  let templateZuid = '';
  let kind: TemplateFileKind | null = null;

  if (fileSegment.endsWith('.json')) {
    templateZuid = fileSegment.slice(0, -'.json'.length);
    kind = 'json';
  } else if (fileSegment.endsWith('.zhtml')) {
    templateZuid = fileSegment.slice(0, -'.zhtml'.length);
    kind = 'zhtml';
  }

  if (!kind || !templateZuid) return null;

  return {
    templateZuid,
    kind,
    basePath: buildTemplateBasePath(templateZuid)
  };
};

const normalizeTemplateMeta = (raw: unknown): TemplateMeta | null => {
  if (!raw || typeof raw !== 'object') return null;
  const source = raw as Record<string, unknown>;

  const zuid = String(source.zuid ?? '').trim();
  if (!zuid) return null;

  const name = String(source.name ?? '').trim() || formatTemplateName(zuid);
  const thumbnail = String(source.thumbnail ?? source.preview ?? '').trim();
  const rawAvailableToModels = Array.isArray(source.availableToModels)
    ? source.availableToModels
        .map((entry) => String(entry ?? '').trim())
        .filter(Boolean)
    : [];
  const availableToModels = rawAvailableToModels.filter(
    (entry) => !entry.startsWith(LEGACY_TERRITORY_TOKEN_PREFIX)
  );
  const availableToModelNamesSource =
    source.availableToModelNames && typeof source.availableToModelNames === 'object'
      ? (source.availableToModelNames as Record<string, unknown>)
      : {};
  const availableToModelNames = Object.entries(availableToModelNamesSource).reduce<
    Record<string, string>
  >((acc, [key, value]) => {
    const normalizedKey = String(key ?? '').trim();
    const normalizedValue = String(value ?? '').trim();
    if (!normalizedKey || !normalizedValue) return acc;
    if (normalizedKey.startsWith(LEGACY_TERRITORY_TOKEN_PREFIX)) return acc;
    acc[normalizedKey] = normalizedValue;
    return acc;
  }, {});

  return {
    zuid,
    name,
    thumbnail,
    availableToModels: Array.from(new Set(availableToModels)),
    ...(Object.keys(availableToModelNames).length > 0 ? { availableToModelNames } : {})
  };
};

const parseTemplateMetaList = (code?: string) => {
  if (!code) return [] as TemplateMeta[];
  const parsed = safeJsonParse<unknown>(code);
  if (!parsed) return [] as TemplateMeta[];

  if (Array.isArray(parsed)) {
    return parsed
      .map((entry) => normalizeTemplateMeta(entry))
      .filter((entry): entry is TemplateMeta => Boolean(entry));
  }

  const single = normalizeTemplateMeta(parsed);
  return single ? [single] : [];
};

export const getTemplateMetaEntries = (views: ViewFile[]) => {
  const metaView = views.find((view) => view.fileName === TEMPLATE_META_PATH);
  return parseTemplateMetaList(metaView?.code);
};

export const collectTemplateEntries = (views: ViewFile[]) => {
  const byBasePath = new Map<string, TemplateEntry>();
  const metaEntries = getTemplateMetaEntries(views);
  const metaByZuid = new Map(metaEntries.map((entry) => [entry.zuid, entry]));

  views.forEach((view) => {
    const parsed = parseTemplateFilePath(view.fileName);
    if (!parsed) return;

    const meta = metaByZuid.get(parsed.templateZuid);
    const existing = byBasePath.get(parsed.basePath) ?? {
      basePath: parsed.basePath,
      zuid: parsed.templateZuid,
      modelZuid: getTemplateModelZuids({ meta, modelZuid: '' })[0] ?? '',
      templateKey: parsed.templateZuid,
      name: meta?.name?.trim() || formatTemplateName(parsed.templateZuid),
      ...(meta ? { meta } : {})
    };

    if (parsed.kind === 'json') {
      existing.jsonView = view;
    } else {
      existing.zhtmlView = view;
    }

    if (meta) {
      existing.meta = meta;
      existing.name = meta.name?.trim() || existing.name;
      existing.modelZuid = getTemplateModelZuids({ meta, modelZuid: existing.modelZuid })[0] ?? existing.modelZuid;
    }

    byBasePath.set(parsed.basePath, existing);
  });

  return Array.from(byBasePath.values()).sort((a, b) => a.name.localeCompare(b.name));
};

export const getStoredTemplateBasePath = () => {
  if (typeof window === 'undefined') return '';
  return window.sessionStorage.getItem(TEMPLATE_SELECTION_STORAGE_KEY) ?? '';
};

export const setStoredTemplateBasePath = (basePath: string) => {
  if (typeof window === 'undefined') return;
  if (basePath) {
    window.sessionStorage.setItem(TEMPLATE_SELECTION_STORAGE_KEY, basePath);
  } else {
    window.sessionStorage.removeItem(TEMPLATE_SELECTION_STORAGE_KEY);
  }
};

export const parseStoredPropertySelection = () => {
  if (typeof window === 'undefined') return null;
  const stored = window.sessionStorage.getItem(SELECTED_PROPERTY_STORAGE_KEY);
  if (!stored) return null;
  const params = new URLSearchParams(stored.startsWith('?') ? stored.slice(1) : stored);
  const scope = params.get('scope');
  const location = params.get('location');
  if (!location) return null;
  return {
    scope:
      scope === 'territory' || scope === 'division' || scope === 'location'
        ? scope
        : 'location',
    location
  } as const;
};

export const resolveTemplateAvailableModels = (
  modelZuid: string,
  scope: TemplateModelScope | null
) => {
  const modelZuids = new Set<string>();
  if (modelZuid) {
    modelZuids.add(modelZuid);
  }

  if (scope === 'territory') {
    modelZuids.add(PROPERTY_MODEL_ZUIDS.division);
    modelZuids.add(PROPERTY_MODEL_ZUIDS.location);
  } else if (scope === 'division') {
    modelZuids.add(PROPERTY_MODEL_ZUIDS.location);
  }

  return Array.from(modelZuids).filter(Boolean);
};

export const getTemplateSourceScope = (entry: Pick<TemplateEntry, 'meta' | 'modelZuid'>) => {
  const firstModelZuid = getTemplateModelZuids(entry)[0] ?? '';
  return getScopeForModelZuid(firstModelZuid);
};

export const resolveTemplateSyndicatedScopes = (entry: Pick<TemplateEntry, 'meta' | 'modelZuid'>) => {
  const availableScopes = Array.from(
    new Set(
      getTemplateModelZuids(entry)
        .map((modelZuid) => getScopeForModelZuid(modelZuid))
        .filter((scope): scope is TemplateModelScope => Boolean(scope))
    )
  );
  if (availableScopes.length > 0) {
    return availableScopes;
  }

  const sourceScope = getTemplateSourceScope(entry);
  if (!sourceScope) return [] as TemplateModelScope[];
  return [sourceScope];
};

export const canTemplateEntryBeUsedForScope = (
  entry: Pick<TemplateEntry, 'meta' | 'modelZuid'>,
  targetScope: TemplateModelScope | null
) => {
  if (!targetScope) return false;
  const sourceScope = getTemplateSourceScope(entry);
  if (!sourceScope) return true;
  return resolveTemplateSyndicatedScopes(entry).includes(targetScope);
};

export const canTemplateEntryBeUsedForModel = (
  entry: Pick<TemplateEntry, 'meta' | 'modelZuid'>,
  targetModelZuid: string | undefined
) => {
  if (!targetModelZuid) return false;

  const availableToModels = getTemplateModelZuids(entry);
  if (availableToModels.length === 0) {
    return true;
  }

  return availableToModels.includes(targetModelZuid);
};

export const canTemplateEntryBeUsedForTerritory = (
  entry: Pick<TemplateEntry, 'meta'>,
  targetTerritoryZuid: string | null | undefined
) => {
  const templateTerritoryZuid = getTemplateTerritoryZuid(entry);
  if (!templateTerritoryZuid) return true;
  return Boolean(targetTerritoryZuid && targetTerritoryZuid.trim() === templateTerritoryZuid);
};
