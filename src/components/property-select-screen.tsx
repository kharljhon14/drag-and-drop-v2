import { useQuery } from '@tanstack/react-query';
import { useNavigate, useRouterState } from '@tanstack/react-router';
import { ArrowLeft, FileText, Loader2, MapPin, Search, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';

import agent from '@/api/agent';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { PREVIEW_LOCK_PASSWORD_KEY } from '@/const';
import { useCurrentInstance } from '@/hooks/api/accounts/use-current-instance';
import { useGetUser } from '@/hooks/api/auth/use-get-user';
import { useCurrentItem } from '@/hooks/api/items/use-current-item';
import { useGetItems } from '@/hooks/api/items/use-get-items';
import { useCurrentModel } from '@/hooks/api/models/use-current-model';
import { useGetEditableModels } from '@/hooks/api/models/use-get-editable-models';
import { useGetModels } from '@/hooks/api/models/use-get-models';
import { usePreviewKey } from '@/hooks/api/settings/use-get-preview-key';
import { useGetSettings } from '@/hooks/api/settings/use-get-settings';
import { useMemberAccess } from '@/hooks/api/staff/use-member-access';
import { useCanvasElements } from '@/hooks/drag-and-drop/use-canvas-elements';
import { useTheme } from '@/hooks/use-theme';
import { DEFAULT_INSTANCE_ID } from '@/lib/instance-config';
import { clearAuthCookies } from '@/lib/utils';
import { getWebengineHost } from '@/lib/webengine';
import type { ContentItem } from '@/types/item';
import type { Model } from '@/types/model';

const normalizeToken = (value?: string | null) => String(value ?? '').trim().toLowerCase();
const ITEMS_PER_PAGE = 20;
const LAST_ITEM_LIST_KEY = 'tsa:lastItemListSearch';
const STARTER_LAYOUT_ALLOWED_ROLES = new Set([
  'territory admin',
  'admin',
  'owner',
  'access admin',
  'developer'
]);
type SelectionScope = 'location' | 'division' | 'territory';
const selectionRowClassName =
  'group flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-border/70 bg-background/80 px-3 py-3 text-left text-sm shadow-xs transition hover:border-primary/40 hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-60';

type ContentListItem = {
  data?: Record<string, unknown>;
  web?: {
    metaTitle?: string | null;
    metaDescription?: string | null;
    metaKeywords?: string | null;
    path?: string | null;
  };
  meta?: {
    ZUID?: string;
    zuid?: string;
    masterZuid?: string;
    masterZUID?: string;
    contentModelZuid?: string;
    contentModelZUID?: string;
  };
};

type ContentListResponse = {
  data?: ContentListItem[];
  _meta?: {
    skip?: number;
    limit?: number;
    page?: number;
    pages?: number;
    totalItems?: number;
  } & Record<string, unknown>;
};

type ContentSection = {
  key: string;
  label: string;
  slug: string;
  modelZuid?: string;
  description?: string;
  sortBy?: string;
  sortOrder?: string;
  filterScope?: 'property' | 'division' | 'territory';
  requiresElevated?: boolean;
  homeScope?: SelectionScope;
};

const CONTENT_SECTIONS: ContentSection[] = [
  {
    key: 'about-us',
    label: 'About Us',
    slug: 'about_us',
    filterScope: 'property'
  },
  {
    key: 'events',
    label: 'Events',
    slug: 'events',
    filterScope: 'property',
    sortBy: 'date',
    sortOrder: 'desc'
  },
  {
    key: 'locations',
    label: 'Locations',
    slug: 'locations',
    filterScope: 'property',
    description: 'Homepage content',
    homeScope: 'location'
  },
  {
    key: 'divisions',
    label: 'Divisions',
    slug: 'divisions',
    filterScope: 'division',
    description: 'Homepage content',
    homeScope: 'division'
  },
  {
    key: 'territories',
    label: 'Territories',
    slug: 'territories',
    filterScope: 'territory',
    description: 'Homepage content',
    homeScope: 'territory'
  },
  {
    key: 'informational',
    label: 'Informational Pages',
    slug: 'informational_pages',
    filterScope: 'property'
  },
  {
    key: 'services',
    label: 'Services',
    slug: 'services',
    filterScope: 'property'
  },
  {
    key: 'stories',
    label: 'Stories',
    slug: 'stories',
    filterScope: 'property',
    sortBy: 'date',
    sortOrder: 'desc'
  },
  {
    key: 'volunteers',
    label: 'Volunteers',
    slug: 'volunteers',
    modelZuid: '6-8489c3a590-kn21jh',
    filterScope: 'property'
  }
];
const META_ITEM_ZUID_SECTIONS = new Set(
  CONTENT_SECTIONS.filter((section) => !section.homeScope).map((section) => section.key)
);

const buildTokenSet = (token: string) => {
  const tokens = new Set([token]);
  if (token.endsWith('y')) {
    tokens.add(`${token.slice(0, -1)}ies`);
  }
  return Array.from(tokens);
};

const matchesModelToken = (model: Model, token: string, exact = false) => {
  const label = normalizeToken(model.label);
  const name = normalizeToken(model.name);
  const tokens = buildTokenSet(token);
  return tokens.some((entry) =>
    exact ? label === entry || name === entry : label.includes(entry) || name.includes(entry)
  );
};

const pickPreferredModel = (models: Model[]) => {
  if (models.length <= 1) return models[0] ?? null;
  const dataset = models.find((model) => model.type === 'dataset');
  return dataset ?? models[0];
};

const findModelByToken = (models: Model[], token: string) => {
  if (models.length === 0) return null;
  const exactMatches = models.filter((model) => matchesModelToken(model, token, true));
  if (exactMatches.length > 0) return pickPreferredModel(exactMatches);
  const partialMatches = models.filter((model) => matchesModelToken(model, token));
  return pickPreferredModel(partialMatches);
};

const findLocationModel = (models: Model[]) =>
  findModelByToken(models, 'location') ?? findModelByToken(models, 'property');

const resolveLocationLabel = (item?: ContentItem | null) =>
  item?.web?.metaTitle || item?.data?.name || item?.meta?.ZUID || 'Untitled location';

const resolveLocationMetaDescription = (item: ContentItem) => {
  const data = item.data as unknown as Record<string, unknown> | undefined;
  const raw =
    item.web?.metaDescription ??
    data?.meta_description ??
    data?.metaDescription ??
    data?.description ??
    data?.summary;
  return String(raw ?? '').trim();
};

const resolveLocationMetaKeywords = (item: ContentItem) => {
  const data = item.data as unknown as Record<string, unknown> | undefined;
  const raw =
    item.web?.metaKeywords ??
    data?.meta_keywords ??
    data?.metaKeywords ??
    data?.keywords;
  if (raw === null || raw === undefined) return '';
  if (Array.isArray(raw)) {
    return raw
      .map((entry) => String(entry ?? '').trim())
      .filter(Boolean)
      .join(' ');
  }
  return String(raw).trim();
};

const resolveLocationSearchText = (item: ContentItem) =>
  [
    resolveLocationLabel(item),
    item.web?.metaTitle ?? '',
    resolveLocationMetaDescription(item),
    resolveLocationMetaKeywords(item),
    item.meta?.ZUID ?? ''
  ]
    .map((value) => String(value ?? '').trim())
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

const resolveContentTitle = (item: ContentListItem) => {
  const data = item.data ?? {};
  const title =
    item.web?.metaTitle ??
    (data.title as string | undefined) ??
    (data.name as string | undefined) ??
    (data.heading as string | undefined) ??
    (data.label as string | undefined);
  return String(title ?? item.meta?.ZUID ?? 'Untitled item');
};

const resolveContentSubtitle = (item: ContentListItem) => {
  const data = item.data ?? {};
  const description =
    item.web?.metaDescription ??
    (data.description as string | undefined) ??
    (data.summary as string | undefined) ??
    (data.subheading as string | undefined);
  return description ? String(description) : '';
};

const resolveContentMetaKeywords = (item: ContentListItem) => {
  const data = item.data ?? {};
  const raw =
    item.web?.metaKeywords ??
    (data.meta_keywords as string | string[] | undefined) ??
    (data.metaKeywords as string | string[] | undefined) ??
    (data.keywords as string | string[] | undefined);
  if (raw === null || raw === undefined) return '';
  if (Array.isArray(raw)) {
    return raw
      .map((entry) => String(entry ?? '').trim())
      .filter(Boolean)
      .join(' ');
  }
  return String(raw).trim();
};

const resolveContentSearchText = (item: ContentListItem) =>
  [
    resolveContentTitle(item),
    resolveContentSubtitle(item),
    resolveContentMetaKeywords(item),
    item.meta?.ZUID ?? item.meta?.zuid ?? '',
    resolveContentPath(item) ?? ''
  ]
    .map((value) => String(value ?? '').trim())
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

const resolveContentPath = (item: ContentListItem) => {
  const data = item.data ?? {};
  const path =
    (data.path as string | undefined) ??
    (data.page_path as string | undefined) ??
    (data.url as string | undefined);
  return path ?? null;
};

const parseRelationalValues = (value: unknown) => {
  if (Array.isArray(value)) {
    return value.map((entry) => String(entry ?? '').trim()).filter(Boolean);
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return [];
    if (trimmed.includes(',')) {
      return trimmed
        .split(',')
        .map((entry) => entry.trim())
        .filter(Boolean);
    }
    return [trimmed];
  }
  if (value === null || value === undefined) return [];
  return [String(value)];
};

const getScopeValuesFromContentItem = (
  item: ContentListItem,
  scope: 'property' | 'division' | 'territory'
) => {
  const data = item.data ?? {};
  const normalizedScope = scope === 'property' ? 'location' : scope;
  const plural = `${normalizedScope}s`;
  const keys = [
    normalizedScope,
    plural,
    `${normalizedScope}_zuid`,
    `${normalizedScope}_zuids`,
    `${normalizedScope}ZUID`,
    `${normalizedScope}ZUIDs`,
    `${normalizedScope}Id`,
    `${normalizedScope}Ids`
  ];
  const values = new Set<string>();
  keys.forEach((key) => {
    parseRelationalValues(data[key]).forEach((entry) => {
      if (entry) values.add(entry);
    });
  });
  return Array.from(values);
};

const resolveContentModelZuid = (item: ContentListItem) => {
  const meta = item.meta ?? {};
  return (
    meta.contentModelZuid ??
    meta.contentModelZUID ??
    (meta as { content_model_zuid?: string | null }).content_model_zuid ??
    null
  );
};

const resolveItemZuid = (item: ContentListItem, preferMetaOnly = false) => {
  const meta = item.meta ?? {};
  const direct = meta.ZUID ?? meta.zuid ?? null;
  if (preferMetaOnly) return direct;
  return direct ?? meta.masterZuid ?? meta.masterZUID ?? null;
};

type SearchFieldProps = {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
};

function SearchField({ value, onChange, placeholder }: SearchFieldProps) {
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="h-10 rounded-xl border-border/70 bg-background/80 pl-9 pr-10 text-sm shadow-xs"
      />
      {value ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={() => onChange('')}
          className="absolute right-1 top-1/2 -translate-y-1/2 rounded-full text-muted-foreground"
          aria-label={`Clear ${placeholder.toLowerCase()}`}
        >
          <X className="size-4" />
        </Button>
      ) : null}
    </div>
  );
}

type SelectionRowButtonProps = {
  title: string;
  subtitle?: string;
  onClick: () => void;
  disabled?: boolean;
  kind?: 'property' | 'content';
};

function SelectionRowButton({
  title,
  subtitle,
  onClick,
  disabled = false,
  kind = 'property'
}: SelectionRowButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={selectionRowClassName}
    >
      <div className="flex min-w-0 items-start gap-3">
        <div className="mt-0.5 flex size-9 items-center justify-center rounded-full bg-muted/60 text-muted-foreground">
          {kind === 'content' ? <FileText className="size-4" /> : <MapPin className="size-4" />}
        </div>
        <div className="min-w-0">
          <p className="truncate font-medium text-foreground">{title}</p>
          {subtitle ? <p className="truncate text-sm text-muted-foreground">{subtitle}</p> : null}
        </div>
      </div>
      <span className="shrink-0 rounded-lg border border-border/70 bg-background px-2.5 py-1 text-xs font-semibold text-muted-foreground transition-colors group-hover:border-primary/40 group-hover:text-foreground">
        Open
      </span>
    </button>
  );
}

type PaginationControlsProps = {
  currentPage: number;
  totalPages: number;
  onPrev: () => void;
  onNext: () => void;
  disablePrev?: boolean;
  disableNext?: boolean;
};

function PaginationControls({
  currentPage,
  totalPages,
  onPrev,
  onNext,
  disablePrev = false,
  disableNext = false
}: PaginationControlsProps) {
  return (
    <div className="flex items-center justify-between gap-2 pt-1">
      <Button
        variant="outline"
        size="sm"
        className="rounded-xl shadow-sm"
        disabled={disablePrev}
        onClick={onPrev}
      >
        Prev
      </Button>
      <span className="text-sm font-medium text-muted-foreground">
        Page {currentPage} of {totalPages}
      </span>
      <Button
        variant="outline"
        size="sm"
        className="rounded-xl shadow-sm"
        disabled={disableNext}
        onClick={onNext}
      >
        Next
      </Button>
    </div>
  );
}

type SelectionSearchState = {
  step: 'location' | 'model' | 'item';
  location?: string | null;
  model?: string | null;
  scope?: SelectionScope | null;
  search?: string | null;
  selectionLocked?: boolean;
};

const buildSelectionSearch = (
  params: SelectionSearchState,
  isSelectionLocked = false
) => {
  const nextSearch = new URLSearchParams();
  nextSearch.set('step', params.step);
  if (params.location) nextSearch.set('location', params.location);
  if (params.model) nextSearch.set('model', params.model);
  if (params.scope) nextSearch.set('scope', params.scope);
  if (params.search) nextSearch.set('q', params.search);
  if (params.selectionLocked ?? isSelectionLocked) nextSearch.set('selection', 'locked');
  return `?${nextSearch.toString()}`;
};

export default function PropertySelectScreen() {
  const navigate = useNavigate();
  const locationState = useRouterState({
    select: (state) => state.location
  });
  const { currentInstance } = useCurrentInstance();
  const { setCurrentModel } = useCurrentModel();
  const { setCurrentItem } = useCurrentItem();
  const setCanvasElements = useCanvasElements((state) => state.setCanvasElements);
  const userQuery = useGetUser();
  const { isDark, toggleTheme } = useTheme();
  const memberAccess = useMemberAccess();
  const modelsQuery = useGetEditableModels(currentInstance?.zuid ?? DEFAULT_INSTANCE_ID);
  const allModelsQuery = useGetModels(currentInstance?.zuid ?? DEFAULT_INSTANCE_ID);
  const settingsQuery = useGetSettings();
  const { previewKey, setPreviewKey } = usePreviewKey();
  const [selectedLocation, setSelectedLocation] = useState<ContentItem | null>(null);
  const [selectedScope, setSelectedScope] = useState<SelectionScope>('location');
  const [selectedSectionKey, setSelectedSectionKey] = useState<string | null>(null);
  const [pageBySection, setPageBySection] = useState<Record<string, number>>({});
  const [locationSearch, setLocationSearch] = useState('');
  const [divisionSearch, setDivisionSearch] = useState('');
  const [territorySearch, setTerritorySearch] = useState('');
  const [locationPage, setLocationPage] = useState(0);
  const [divisionPage, setDivisionPage] = useState(0);
  const [territoryPage, setTerritoryPage] = useState(0);
  const [itemSearch, setItemSearch] = useState('');
  const userData = userQuery.data?.data;
  const firstName = userData?.firstName ?? 'Guest';
  const lastName = userData?.lastName ?? '';
  const userEmail = userData?.email ?? '';
  const userInitial = firstName ? firstName[0]?.toUpperCase() : 'G';
  const displayName = `${firstName} ${lastName}`.trim() || 'Guest';

  const handleLogout = () => {
    clearAuthCookies();
    navigate({ to: '/login', replace: true });
  };

  const searchParams = useMemo(() => {
    const search = locationState.search;
    if (typeof search === 'string') {
      return new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
    }
    if (!search) return new URLSearchParams();
    const entries: [string, string][] = Object.entries(search).flatMap(([key, value]) => {
      if (value === undefined || value === null) return [];
      if (Array.isArray(value)) {
        return value.map((entry) => [key, String(entry)] as [string, string]);
      }
      return [[key, String(value)] as [string, string]];
    });
    return new URLSearchParams(entries);
  }, [locationState.search]);

  const flowStepParam = searchParams.get('step');
  const flowStep =
    flowStepParam === 'location' || flowStepParam === 'model' || flowStepParam === 'item'
      ? flowStepParam
      : 'location';
  const scopeParam = searchParams.get('scope');
  const scopeFromParams: SelectionScope =
    scopeParam === 'division' || scopeParam === 'territory' ? scopeParam : 'location';
  const locationParam = searchParams.get('location') ?? '';
  const modelParam = searchParams.get('model') ?? '';
  const searchParam = searchParams.get('q') ?? '';
  const isSelectionLocked = searchParams.get('selection') === 'locked';

  useEffect(() => {
    if (flowStep !== 'item') {
      setItemSearch((prev) => (prev ? '' : prev));
      return;
    }
    setItemSearch((prev) => (prev === searchParam ? prev : searchParam));
  }, [flowStep, searchParam]);

  useEffect(() => {
    if (selectedScope !== scopeFromParams) {
      setSelectedScope(scopeFromParams);
    }
  }, [scopeFromParams, selectedScope]);

  useEffect(() => {
    if (flowStep !== 'item') return;
    if (!selectedSectionKey) return;
    setPageBySection((prev) => ({
      ...prev,
      [selectedSectionKey]: 0
    }));
  }, [flowStep, searchParam, selectedSectionKey]);

  const updateSearch = useCallback(
    (
      params: {
        step?: 'location' | 'model' | 'item';
        location?: string | null;
        model?: string | null;
        scope?: SelectionScope | null;
        search?: string | null;
      },
      replace = false
    ) => {
      const next = new URLSearchParams();
      if (params.step) next.set('step', params.step);
      if (params.location) next.set('location', params.location);
      if (params.model) next.set('model', params.model);
      if (params.scope) next.set('scope', params.scope);
      if (params.search) next.set('q', params.search);
      if (isSelectionLocked) next.set('selection', 'locked');
      const searchString = next.toString();
      const to = `${locationState.pathname}${searchString ? `?${searchString}` : ''}`;
      const currentSearch = searchParams.toString();
      if (searchString === currentSearch) return;
      navigate({ to, replace });
    },
    [isSelectionLocked, locationState.pathname, navigate, searchParams]
  );

  const persistSelectionSearch = useCallback((params: SelectionSearchState) => {
    if (typeof window === 'undefined') return;
    window.sessionStorage.setItem(LAST_ITEM_LIST_KEY, buildSelectionSearch(params, isSelectionLocked));
  }, [isSelectionLocked]);

  useEffect(() => {
    if (flowStepParam) return;
    if (typeof window === 'undefined') return;
    const stored = window.sessionStorage.getItem(LAST_ITEM_LIST_KEY);
    if (!stored) return;
    const normalizedStored = stored.startsWith('?') ? stored : `?${stored}`;
    const currentSearch = searchParams.toString();
    const storedSearch = normalizedStored.startsWith('?')
      ? normalizedStored.slice(1)
      : normalizedStored;
    if (storedSearch === currentSearch) return;
    navigate({ to: `${locationState.pathname}${normalizedStored}`, replace: true });
  }, [flowStepParam, locationState.pathname, navigate, searchParams]);

  useEffect(() => {
    if (flowStep !== 'item') return;
    if (itemSearch === searchParam) return;
    const handle = window.setTimeout(() => {
      updateSearch(
        {
          step: 'item',
          location: locationParam || null,
          model: modelParam || null,
          scope: selectedScope,
          search: itemSearch.trim() || null
        },
        true
      );
      persistSelectionSearch({
        step: 'item',
        location: locationParam || null,
        model: modelParam || null,
        scope: selectedScope,
        search: itemSearch.trim() || null
      });
    }, 400);
    return () => window.clearTimeout(handle);
  }, [
    flowStep,
    itemSearch,
    locationParam,
    modelParam,
    persistSelectionSearch,
    searchParam,
    selectedScope,
    updateSearch
  ]);

  useEffect(() => {
    if (!isSelectionLocked || !locationParam || flowStep !== 'location') return;
    updateSearch(
      {
        step: modelParam ? 'item' : 'model',
        location: locationParam,
        model: modelParam || null,
        scope: selectedScope,
        search: searchParam || null
      },
      true
    );
  }, [
    flowStep,
    isSelectionLocked,
    locationParam,
    modelParam,
    searchParam,
    selectedScope,
    updateSearch
  ]);

  const locationModel = useMemo(() => {
    if (!allModelsQuery.data?.data) return null;
    return findLocationModel(allModelsQuery.data.data);
  }, [allModelsQuery.data]);

  const divisionModel = useMemo(() => {
    if (!allModelsQuery.data?.data) return null;
    return findModelByToken(allModelsQuery.data.data, 'division');
  }, [allModelsQuery.data]);

  const territoryModel = useMemo(() => {
    if (!allModelsQuery.data?.data) return null;
    return findModelByToken(allModelsQuery.data.data, 'territory');
  }, [allModelsQuery.data]);

  useEffect(() => {
    if (!settingsQuery.isSuccess) return;
    const previewValue = settingsQuery.data.data.find(
      (setting) => setting.key === PREVIEW_LOCK_PASSWORD_KEY
    );
    if (previewValue) setPreviewKey(previewValue.value);
  }, [settingsQuery.isSuccess, settingsQuery.data, setPreviewKey]);

  const itemsQuery = useGetItems(
    currentInstance?.zuid ?? DEFAULT_INSTANCE_ID,
    locationModel?.ZUID,
    locationModel?.label,
    1000,
    { fetchAll: true }
  );
  const divisionsQuery = useGetItems(
    currentInstance?.zuid ?? DEFAULT_INSTANCE_ID,
    divisionModel?.ZUID,
    divisionModel?.label,
    1000,
    { fetchAll: true }
  );
  const territoriesQuery = useGetItems(
    currentInstance?.zuid ?? DEFAULT_INSTANCE_ID,
    territoryModel?.ZUID,
    territoryModel?.label,
    1000,
    { fetchAll: true }
  );
  // Template selection UI removed; no template view query needed here.

  const visibleItems = useMemo(() => {
    if (!locationModel) return [] as ContentItem[];
    if (!memberAccess.isSuccess) return [] as ContentItem[];
    if (!memberAccess.isMember) return [] as ContentItem[];

    const items = itemsQuery.data?.data ?? [];
    const allowedLocations = memberAccess.allowedLocations;
    if (allowedLocations.size === 0) return [] as ContentItem[];

    return items.filter((item) => {
      if (allowedLocations.has(item.meta.ZUID) || allowedLocations.has(item.meta.masterZUID)) {
        return true;
      }
      const siblings = item.siblings ? Object.values(item.siblings) : [];
      return siblings.some((zuid) => allowedLocations.has(zuid));
    });
  }, [
    locationModel,
    memberAccess.isSuccess,
    memberAccess.isMember,
    memberAccess.allowedLocations,
    itemsQuery.data
  ]);

  const visibleDivisions = useMemo(() => {
    const items = divisionsQuery.data?.data ?? [];
    if (!memberAccess.isSuccess) return [];
    if (!memberAccess.isMember) return [];
    const allowedDivisions = memberAccess.allowedDivisions;
    if (allowedDivisions.size === 0) return [];
    return items.filter((item) => {
      if (
        allowedDivisions.has(item.meta.ZUID) ||
        allowedDivisions.has(item.meta.masterZUID)
      ) {
        return true;
      }
      const siblings = item.siblings ? Object.values(item.siblings) : [];
      return siblings.some((zuid) => allowedDivisions.has(zuid));
    });
  }, [
    divisionsQuery.data,
    memberAccess.isMember,
    memberAccess.isSuccess,
    memberAccess.allowedDivisions
  ]);

  const visibleTerritories = useMemo(() => {
    const items = territoriesQuery.data?.data ?? [];
    if (!memberAccess.isSuccess) return [];
    if (!memberAccess.isMember) return [];
    const allowedTerritories = memberAccess.allowedTerritories;
    if (allowedTerritories.size === 0) return [];
    return items.filter((item) => {
      if (
        allowedTerritories.has(item.meta.ZUID) ||
        allowedTerritories.has(item.meta.masterZUID)
      ) {
        return true;
      }
      const siblings = item.siblings ? Object.values(item.siblings) : [];
      return siblings.some((zuid) => allowedTerritories.has(zuid));
    });
  }, [
    memberAccess.allowedTerritories,
    memberAccess.isMember,
    memberAccess.isSuccess,
    territoriesQuery.data
  ]);

  // Template selection UI removed; keep storage reset to avoid stale selections.

  const filteredLocations = useMemo(() => {
    const search = locationSearch.trim().toLowerCase();
    if (!search) return visibleItems;
    return visibleItems.filter((item) => resolveLocationSearchText(item).includes(search));
  }, [locationSearch, visibleItems]);

  const filteredDivisions = useMemo(() => {
    const search = divisionSearch.trim().toLowerCase();
    if (!search) return visibleDivisions;
    return visibleDivisions.filter((item) => resolveLocationSearchText(item).includes(search));
  }, [divisionSearch, visibleDivisions]);

  const filteredTerritories = useMemo(() => {
    const search = territorySearch.trim().toLowerCase();
    if (!search) return visibleTerritories;
    return visibleTerritories.filter((item) => resolveLocationSearchText(item).includes(search));
  }, [territorySearch, visibleTerritories]);

  const locationTotalPages = Math.max(1, Math.ceil(filteredLocations.length / ITEMS_PER_PAGE));
  const divisionTotalPages = Math.max(1, Math.ceil(filteredDivisions.length / ITEMS_PER_PAGE));
  const territoryTotalPages = Math.max(1, Math.ceil(filteredTerritories.length / ITEMS_PER_PAGE));

  useEffect(() => {
    setLocationPage(0);
  }, [locationSearch]);

  useEffect(() => {
    setDivisionPage(0);
  }, [divisionSearch]);

  useEffect(() => {
    setTerritoryPage(0);
  }, [territorySearch]);

  useEffect(() => {
    if (locationPage >= locationTotalPages) setLocationPage(0);
  }, [locationPage, locationTotalPages]);

  useEffect(() => {
    if (divisionPage >= divisionTotalPages) setDivisionPage(0);
  }, [divisionPage, divisionTotalPages]);

  useEffect(() => {
    if (territoryPage >= territoryTotalPages) setTerritoryPage(0);
  }, [territoryPage, territoryTotalPages]);

  const pagedLocations = useMemo(() => {
    const start = locationPage * ITEMS_PER_PAGE;
    return filteredLocations.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredLocations, locationPage]);

  const pagedDivisions = useMemo(() => {
    const start = divisionPage * ITEMS_PER_PAGE;
    return filteredDivisions.slice(start, start + ITEMS_PER_PAGE);
  }, [divisionPage, filteredDivisions]);

  const pagedTerritories = useMemo(() => {
    const start = territoryPage * ITEMS_PER_PAGE;
    return filteredTerritories.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredTerritories, territoryPage]);

  const selectionItems = useMemo(() => {
    switch (selectedScope) {
      case 'division':
        return visibleDivisions;
      case 'territory':
        return visibleTerritories;
      default:
        return visibleItems;
    }
  }, [selectedScope, visibleDivisions, visibleTerritories, visibleItems]);

  const isLoading =
    modelsQuery.isLoading ||
    modelsQuery.isFetching ||
    allModelsQuery.isLoading ||
    allModelsQuery.isFetching ||
    memberAccess.isLoading ||
    (locationModel ? itemsQuery.isLoading || itemsQuery.isFetching : false);

  const isError =
    modelsQuery.isError ||
    allModelsQuery.isError ||
    itemsQuery.isError ||
    memberAccess.isError ||
    Boolean(allModelsQuery.data && !locationModel);

  const roleName = modelsQuery.roleName?.toLowerCase() ?? '';
  const systemRole = modelsQuery.systemRole;
  const isElevated =
    roleName.includes('admin') ||
    Boolean(systemRole?.grant) ||
    Boolean(systemRole?.publish);
  const canAccessStarterLayoutLibrary = useMemo(
    () => STARTER_LAYOUT_ALLOWED_ROLES.has(roleName.trim().toLowerCase()),
    [roleName]
  );

  const activeSections = useMemo(() => {
    return CONTENT_SECTIONS.filter((section) => {
      if (section.requiresElevated) return isElevated;
      if (section.homeScope && section.homeScope !== selectedScope) return false;
      return true;
    }).map((section) => {
      if (section.homeScope && section.homeScope === selectedScope) {
        return { ...section, label: 'Homepage' };
      }
      return section;
    });
  }, [isElevated, selectedScope]);

  const effectiveSectionKey =
    selectedSectionKey ?? (flowStep === 'item' ? modelParam : null);
  const selectedSection = useMemo(
    () =>
      activeSections.find((section) => section.key === effectiveSectionKey) ??
      CONTENT_SECTIONS.find((section) => section.key === effectiveSectionKey) ??
      null,
    [activeSections, effectiveSectionKey]
  );

  useEffect(() => {
    if (flowStep !== 'location' && !locationParam) {
      updateSearch({ step: 'location', location: null, model: null, scope: selectedScope }, true);
    }
  }, [flowStep, locationParam, selectedScope, updateSearch]);

  useEffect(() => {
    if (!locationParam || selectedLocation?.meta.ZUID === locationParam) return;
    if (!memberAccess.isSuccess) return;
    if (selectedScope === 'location' && !itemsQuery.isSuccess) return;
    if (selectedScope === 'division' && !divisionsQuery.isSuccess) return;
    if (selectedScope === 'territory' && !territoriesQuery.isSuccess) return;
    const match = selectionItems.find((item) => item.meta.ZUID === locationParam);
    if (match) {
      setSelectedLocation(match);
      return;
    }
    updateSearch({ step: 'location', location: null, model: null, scope: selectedScope }, true);
  }, [
    locationParam,
    memberAccess.isSuccess,
    itemsQuery.isSuccess,
    divisionsQuery.isSuccess,
    territoriesQuery.isSuccess,
    selectedLocation?.meta.ZUID,
    selectedScope,
    selectionItems,
    updateSearch
  ]);

  useEffect(() => {
    if (flowStep !== 'item') {
      if (selectedSectionKey) setSelectedSectionKey(null);
      return;
    }
    if (!modelParam) {
      updateSearch({ step: 'model', location: locationParam, model: null, scope: selectedScope }, true);
      return;
    }
    if (!selectedSection) {
      updateSearch({ step: 'model', location: locationParam, model: null, scope: selectedScope }, true);
      return;
    }
    if (selectedSectionKey !== modelParam) {
      setSelectedSectionKey(modelParam);
    }
  }, [
    flowStep,
    locationParam,
    modelParam,
    selectedScope,
    selectedSection,
    selectedSectionKey,
    updateSearch
  ]);

  const contentHost = useMemo(
    () => getWebengineHost(currentInstance?.randomHash),
    [currentInstance?.randomHash]
  );

  const propertyFilter = selectedScope === 'location' ? selectedLocation?.meta.ZUID ?? '' : '';
  const divisionFilter =
    selectedScope === 'division'
      ? selectedLocation?.meta.ZUID ?? ''
      : String(selectedLocation?.data?.division ?? '').trim();
  const territoryFilter =
    selectedScope === 'territory'
      ? selectedLocation?.meta.ZUID ?? ''
      : String(selectedLocation?.data?.territory ?? '').trim();
  const contentReady = Boolean(previewKey && selectedLocation && flowStep !== 'location');
  const appliedSearch = flowStep === 'item' ? searchParam.trim() : '';

  useEffect(() => {
    if (!selectedLocation) {
      setPageBySection({});
      setSelectedSectionKey(null);
      return;
    }
    setPageBySection({});
    setSelectedSectionKey(null);
  }, [selectedLocation, selectedLocation?.meta.ZUID]);

  const sectionPage = selectedSection ? pageBySection[selectedSection.key] ?? 0 : 0;
  const baseSectionScope = selectedSection?.filterScope ?? 'property';
  const sectionScope =
    selectedScope === 'location'
      ? baseSectionScope
      : selectedScope === 'division'
        ? 'division'
        : 'territory';
  const sectionLimit = ITEMS_PER_PAGE;
  const sectionSkip = sectionPage * ITEMS_PER_PAGE;
  const selectedSectionSlug = selectedSection?.slug ?? '';
  const selectedSectionSortBy = selectedSection?.sortBy ?? '';
  const selectedSectionSortOrder = selectedSection?.sortOrder ?? '';
  const scopedProperty = sectionScope === 'property' ? propertyFilter : '';
  const scopedDivision = sectionScope === 'division' ? divisionFilter : '';
  const scopedTerritory = sectionScope === 'territory' ? territoryFilter : '';
  const sectionHasScopeValue = selectedSection
    ? sectionScope === 'division'
      ? Boolean(scopedDivision)
      : sectionScope === 'territory'
        ? Boolean(scopedTerritory)
        : Boolean(scopedProperty)
    : false;
  const sectionReady = Boolean(
    contentReady &&
      selectedSection &&
      sectionHasScopeValue &&
      (selectedSection.modelZuid ? currentInstance?.zuid : contentHost)
  );

  const contentQuery = useQuery({
    enabled: sectionReady,
    queryKey: [
      'content-list',
      selectedSection?.key ?? '',
      previewKey ?? '',
      scopedProperty,
      scopedDivision,
      scopedTerritory,
      appliedSearch,
      sectionSkip,
      sectionLimit,
      selectedSectionSortBy,
      selectedSectionSortOrder,
      selectedSectionSlug,
      selectedSection?.modelZuid ?? '',
      contentHost
    ],
    staleTime: 1000 * 60 * 10,
    gcTime: 1000 * 60 * 30,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: false,
    placeholderData: (previousData) => previousData,
    queryFn: async () => {
      if (selectedSection?.modelZuid && currentInstance?.zuid) {
        const response = await agent.item.getItems(
          currentInstance.zuid,
          selectedSection.modelZuid,
          1000
        );
        const allItems = (response.data ?? []).map<ContentListItem>((entry) => ({
          data: ((entry.data ?? {}) as unknown) as Record<string, unknown>,
          web: {
            metaTitle: entry.web?.metaTitle ?? null,
            metaDescription: entry.web?.metaDescription ?? null,
            metaKeywords: entry.web?.metaKeywords ?? null,
            path: entry.web?.path ?? null
          },
          meta: {
            ZUID: entry.meta?.ZUID,
            zuid: entry.meta?.ZUID,
            masterZuid: entry.meta?.masterZUID,
            masterZUID: entry.meta?.masterZUID,
            contentModelZuid: entry.meta?.contentModelZUID,
            contentModelZUID: entry.meta?.contentModelZUID
          }
        }));

        const scopeFiltered = allItems.filter((item) => {
          if (sectionScope === 'division') {
            const values = getScopeValuesFromContentItem(item, 'division');
            return scopedDivision ? values.includes(scopedDivision) : true;
          }
          if (sectionScope === 'territory') {
            const values = getScopeValuesFromContentItem(item, 'territory');
            return scopedTerritory ? values.includes(scopedTerritory) : true;
          }
          const values = getScopeValuesFromContentItem(item, 'property');
          return scopedProperty ? values.includes(scopedProperty) : true;
        });

        const searchFiltered = appliedSearch
          ? scopeFiltered.filter((item) => resolveContentSearchText(item).includes(appliedSearch))
          : scopeFiltered;
        const paged = searchFiltered.slice(sectionSkip, sectionSkip + sectionLimit);
        const totalItems = searchFiltered.length;
        const pages = Math.max(1, Math.ceil(totalItems / sectionLimit));
        const page = Math.floor(sectionSkip / sectionLimit) + 1;

        return {
          data: paged,
          _meta: {
            page,
            pages,
            skip: sectionSkip,
            limit: sectionLimit,
            totalItems
          }
        } as ContentListResponse;
      }

      if (!selectedSectionSlug) {
        return { data: [] } as ContentListResponse;
      }
      const url = new URL(
        `https://${contentHost}/datasets/mobile_editor/content_list/${selectedSectionSlug}.json`
      );
      url.searchParams.set('zpw', previewKey ?? '');
      url.searchParams.set('skip', String(sectionSkip));
      url.searchParams.set('limit', String(sectionLimit));
      url.searchParams.set('search', appliedSearch);
      url.searchParams.set('property', scopedProperty);
      url.searchParams.set('division', scopedDivision);
      url.searchParams.set('territory', scopedTerritory);
      url.searchParams.set('sort_by', selectedSectionSortBy || 'date');
      url.searchParams.set('sort_order', selectedSectionSortOrder || 'desc');

      const response = await fetch(url.toString());
      if (!response.ok) {
        throw new Error('Failed to load content list');
      }
      return (await response.json()) as ContentListResponse;
    }
  });

  const handleLocationSelect = (item: ContentItem, scope: SelectionScope) => {
    setSelectedLocation(item);
    setSelectedScope(scope);
    updateSearch({
      step: 'model',
      location: item.meta.ZUID,
      model: null,
      scope,
      search: null
    });
  };

  const handleSectionSelect = (section: ContentSection) => {
    if (section.homeScope && selectedLocation?.meta?.ZUID) {
      const modelZuid = selectedLocation.meta.contentModelZUID;
      if (modelZuid) {
        persistSelectionSearch({
          step: 'model',
          location: selectedLocation.meta.ZUID,
          scope: selectedScope
        });
        handleItemOpen(section, {
          data: (selectedLocation.data ?? {}) as unknown as Record<string, unknown>,
          meta: {
            ZUID: selectedLocation.meta.ZUID,
            contentModelZuid: modelZuid
          }
        }, 'model');
        return;
      }
    }
    setSelectedSectionKey(section.key);
    setPageBySection((prev) => ({ ...prev, [section.key]: 0 }));
    if (selectedLocation) {
      updateSearch({
        step: 'item',
        location: selectedLocation.meta.ZUID,
        model: section.key,
        scope: selectedScope,
        search: null
      });
    }
    persistSelectionSearch({
      step: 'item',
      location: selectedLocation?.meta.ZUID ?? null,
      model: section.key,
      scope: selectedScope
    });
  };

  const handleItemOpen = (
    section: ContentSection,
    item: ContentListItem,
    returnStep: 'model' | 'item' = 'item'
  ) => {
    const modelZuid = resolveContentModelZuid(item) ?? section.modelZuid ?? null;
    const itemZuid = resolveItemZuid(item, META_ITEM_ZUID_SECTIONS.has(section.key));
    if (!modelZuid || !itemZuid) return;

    if (
      returnStep === 'item' &&
      (flowStep !== 'item' ||
        locationParam !== (selectedLocation?.meta.ZUID ?? '') ||
        modelParam !== section.key)
    ) {
      updateSearch({
        step: 'item',
        location: selectedLocation?.meta.ZUID ?? null,
        model: section.key,
        scope: selectedScope,
        search: itemSearch.trim() || null
      });
    }
    const selectionState =
      returnStep === 'model'
        ? {
            step: 'model' as const,
            location: selectedLocation?.meta.ZUID ?? null,
            scope: selectedScope,
            selectionLocked: isSelectionLocked
          }
        : {
            step: 'item' as const,
            location: selectedLocation?.meta.ZUID ?? null,
            model: section.key,
            scope: selectedScope,
            search: itemSearch.trim() || null,
            selectionLocked: isSelectionLocked
          };
    const selectionSearch = buildSelectionSearch(selectionState, isSelectionLocked);
    persistSelectionSearch(selectionState);

    const modelEntry = modelsQuery.data?.data.find((model) => model.ZUID === modelZuid);
    const permission = modelsQuery.permissionsByModel?.[modelZuid];
    const name = resolveContentTitle(item);

    setCurrentModel({
      label: modelEntry?.label ?? section.label,
      zuid: modelZuid,
      canRead: permission?.canRead ?? true,
      canUpdate: permission?.canUpdate ?? true
    });
    setCurrentItem({
      name,
      zuid: itemZuid,
      path: resolveContentPath(item),
      kind: 'item'
    });
    setCanvasElements([], { markDirty: false });

    navigate({
      to: `/${DEFAULT_INSTANCE_ID}/${modelZuid}/${itemZuid}${selectionSearch}`,
      replace: false
    });
  };

  const shouldRestoreLockedSelection =
    isSelectionLocked && Boolean(locationParam) && !selectedLocation;
  const shouldShowLocationStep = shouldRestoreLockedSelection
    ? false
    : !selectedLocation
      ? !isSelectionLocked || !locationParam
      : flowStep === 'location';

  return (
    <div className="h-screen overflow-y-auto bg-background text-foreground">
      <div className="absolute right-4 top-4 z-20">
        <Popover>
          <PopoverTrigger asChild>
            <Button
              size="icon"
              variant="ghost"
              className="rounded-full border border-border/70 bg-background/90 shadow-sm"
              aria-label="Profile menu"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-primary-foreground shadow-sm">
                {userInitial}
              </span>
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-56 p-0">
            <div className="p-3">
              <p className="truncate text-sm font-semibold text-foreground">{displayName}</p>
              <p className="truncate text-xs text-muted-foreground">{userEmail || 'Signed in'}</p>
            </div>
            <div className="border-t border-border/70 p-1">
              <Button
                variant="ghost"
                className="w-full justify-start rounded-lg"
                onClick={toggleTheme}
                aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              >
                {isDark ? 'Light mode' : 'Dark mode'}
              </Button>
              <Button
                variant="ghost"
                className="w-full justify-start rounded-lg"
                onClick={handleLogout}
              >
                Log out
              </Button>
            </div>
          </PopoverContent>
        </Popover>
      </div>
      <div className="mx-auto w-full max-w-[1600px] px-4 pb-12 pt-16">
        <div className="flex w-full flex-col gap-6">
          <div className="grid gap-6 md:grid-cols-[1.1fr_0.9fr] md:items-end">
            <div>
              <p className="text-xs uppercase tracking-[0.3em] text-muted-foreground">
                Welcome back
              </p>
              <h1 className="mt-3 text-3xl font-semibold text-foreground sm:text-4xl">
                {flowStep === 'location'
                  ? 'Select a Property'
                  : flowStep === 'item'
                    ? 'Select Content Item'
                    : 'Select a Model'}
              </h1>
            </div>
            {flowStep === 'location' && canAccessStarterLayoutLibrary && (
              <div className="flex md:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  className="rounded-lg"
                  onClick={() => navigate({ to: '/pvl/templates' })}
                >
                  Starter Layout Library
                </Button>
              </div>
            )}
          </div>

          {shouldRestoreLockedSelection ? (
            <Card className="rounded-2xl border-border/70 bg-background/90 shadow-sm">
              <CardContent className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" />
                Restoring selection...
              </CardContent>
            </Card>
          ) : shouldShowLocationStep ? (
            <div className="space-y-4">
              <Card className="rounded-2xl border-border/70 bg-background/90 shadow-sm">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base font-semibold text-foreground">
                    Your locations
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {isLoading && (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Loader2 className="size-4 animate-spin" />
                      Loading locations...
                    </div>
                  )}

                  {!isLoading && isError && (
                    <div className="rounded-lg border border-dashed border-border/70 bg-muted/20 p-4 text-sm text-muted-foreground">
                      {allModelsQuery.data && !locationModel
                        ? 'No location model was found. Update the model label to include "Location".'
                        : 'Unable to load locations right now. Please refresh and try again.'}
                    </div>
                  )}

                  {!isLoading && !isError && memberAccess.isSuccess && !memberAccess.isMember && (
                    <div className="rounded-lg border border-dashed border-border/70 bg-muted/20 p-4 text-sm text-muted-foreground">
                      Your account does not have location access yet. Contact an administrator to be
                      added.
                    </div>
                  )}

                  {!isLoading && !isError && memberAccess.isSuccess && memberAccess.isMember && (
                    <>
                      <div className="space-y-3 rounded-2xl border border-border/70 bg-background/90 p-3 shadow-sm">
                        <SearchField
                          value={locationSearch}
                          onChange={setLocationSearch}
                          placeholder="Search locations..."
                        />
                        {pagedLocations.length > 0 ? (
                          <div className="space-y-2">
                            {pagedLocations.map((item) => (
                              <SelectionRowButton
                                key={item.meta.ZUID}
                                title={resolveLocationLabel(item)}
                                onClick={() => handleLocationSelect(item, 'location')}
                              />
                            ))}
                          </div>
                        ) : (
                          <div className="rounded-xl border border-dashed border-border/70 bg-muted/20 p-4 text-sm text-muted-foreground">
                            No locations found.
                          </div>
                        )}
                      </div>
                      {filteredLocations.length > ITEMS_PER_PAGE && (
                        <PaginationControls
                          currentPage={locationPage + 1}
                          totalPages={locationTotalPages}
                          disablePrev={locationPage === 0}
                          disableNext={locationPage + 1 >= locationTotalPages}
                          onPrev={() => setLocationPage((prev) => Math.max(0, prev - 1))}
                          onNext={() =>
                            setLocationPage((prev) => Math.min(locationTotalPages - 1, prev + 1))
                          }
                        />
                      )}
                    </>
                  )}

                  {!isLoading &&
                    !isError &&
                    memberAccess.isSuccess &&
                    memberAccess.isMember &&
                    visibleItems.length === 0 && (
                      <div className="rounded-lg border border-dashed border-border/70 bg-muted/20 p-4 text-sm text-muted-foreground">
                        No locations are assigned to your account yet.
                      </div>
                    )}
                </CardContent>
              </Card>

              <div className="grid gap-4 md:grid-cols-2">
                <Card className="rounded-2xl border-border/70 bg-background/90 shadow-sm">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base font-semibold text-foreground">
                      Your divisions
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {!divisionModel && (
                      <div className="rounded-lg border border-dashed border-border/70 bg-muted/20 p-3 text-sm text-muted-foreground">
                        No division model was found.
                      </div>
                    )}
                    {divisionsQuery.isLoading && (
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Loader2 className="size-4 animate-spin" />
                        Loading divisions...
                      </div>
                    )}
                    {!divisionsQuery.isLoading &&
                      memberAccess.isSuccess &&
                      memberAccess.isMember &&
                      visibleDivisions.length === 0 && (
                        <div className="rounded-lg border border-dashed border-border/70 bg-muted/20 p-3 text-sm text-muted-foreground">
                          No divisions are assigned to your account yet.
                        </div>
                      )}
                    {!divisionsQuery.isLoading && visibleDivisions.length > 0 && (
                      <div className="space-y-3">
                        <SearchField
                          value={divisionSearch}
                          onChange={setDivisionSearch}
                          placeholder="Search divisions..."
                        />
                        {pagedDivisions.length > 0 ? (
                          <div className="space-y-2">
                            {pagedDivisions.map((item) => (
                              <SelectionRowButton
                                key={item.meta.ZUID}
                                title={resolveLocationLabel(item)}
                                onClick={() => handleLocationSelect(item, 'division')}
                              />
                            ))}
                          </div>
                        ) : (
                          <div className="rounded-xl border border-dashed border-border/70 bg-muted/20 p-4 text-sm text-muted-foreground">
                            No divisions found.
                          </div>
                        )}
                      </div>
                    )}
                    {filteredDivisions.length > ITEMS_PER_PAGE && (
                      <PaginationControls
                        currentPage={divisionPage + 1}
                        totalPages={divisionTotalPages}
                        disablePrev={divisionPage === 0}
                        disableNext={divisionPage + 1 >= divisionTotalPages}
                        onPrev={() => setDivisionPage((prev) => Math.max(0, prev - 1))}
                        onNext={() =>
                          setDivisionPage((prev) => Math.min(divisionTotalPages - 1, prev + 1))
                        }
                      />
                    )}
                  </CardContent>
                </Card>

                <Card className="rounded-2xl border-border/70 bg-background/90 shadow-sm">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base font-semibold text-foreground">
                      Your territories
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {!territoryModel && (
                      <div className="rounded-lg border border-dashed border-border/70 bg-muted/20 p-3 text-sm text-muted-foreground">
                        No territory model was found.
                      </div>
                    )}
                    {territoriesQuery.isLoading && (
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Loader2 className="size-4 animate-spin" />
                        Loading territories...
                      </div>
                    )}
                    {!territoriesQuery.isLoading &&
                      memberAccess.isSuccess &&
                      memberAccess.isMember &&
                      visibleTerritories.length === 0 && (
                        <div className="rounded-lg border border-dashed border-border/70 bg-muted/20 p-3 text-sm text-muted-foreground">
                          No territories are assigned to your account yet.
                        </div>
                      )}
                    {!territoriesQuery.isLoading && visibleTerritories.length > 0 && (
                      <div className="space-y-3">
                        <SearchField
                          value={territorySearch}
                          onChange={setTerritorySearch}
                          placeholder="Search territories..."
                        />
                        {pagedTerritories.length > 0 ? (
                          <div className="space-y-2">
                            {pagedTerritories.map((item) => (
                              <SelectionRowButton
                                key={item.meta.ZUID}
                                title={resolveLocationLabel(item)}
                                onClick={() => handleLocationSelect(item, 'territory')}
                              />
                            ))}
                          </div>
                        ) : (
                          <div className="rounded-xl border border-dashed border-border/70 bg-muted/20 p-4 text-sm text-muted-foreground">
                            No territories found.
                          </div>
                        )}
                      </div>
                    )}
                    {filteredTerritories.length > ITEMS_PER_PAGE && (
                      <PaginationControls
                        currentPage={territoryPage + 1}
                        totalPages={territoryTotalPages}
                        disablePrev={territoryPage === 0}
                        disableNext={territoryPage + 1 >= territoryTotalPages}
                        onPrev={() => setTerritoryPage((prev) => Math.max(0, prev - 1))}
                        onNext={() =>
                          setTerritoryPage((prev) => Math.min(territoryTotalPages - 1, prev + 1))
                        }
                      />
                    )}
                  </CardContent>
                </Card>
              </div>
            </div>
          ) : (
            <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
              <Card className="rounded-2xl border-border/70 bg-background/90 shadow-sm lg:sticky lg:top-16 lg:self-start">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base font-semibold text-foreground">
                    {selectedScope === 'division'
                      ? 'Selected division'
                      : selectedScope === 'territory'
                        ? 'Selected territory'
                        : 'Selected location'}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="rounded-xl border border-border/70 bg-muted/10 p-3">
                    <p className="text-sm font-semibold text-foreground">
                      {resolveLocationLabel(selectedLocation)}
                    </p>
                  </div>
                  {!(isSelectionLocked && (flowStep === 'model' || flowStep === 'item')) ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setSelectedLocation(null);
                        setSelectedSectionKey(null);
                        updateSearch({
                          step: 'location',
                          location: null,
                          model: null,
                          scope: selectedScope
                        });
                      }}
                      className="w-full gap-2 rounded-xl shadow-sm"
                    >
                      <ArrowLeft className="size-4" />
                      Change selection
                    </Button>
                  ) : null}
                </CardContent>
              </Card>

              {flowStep === 'model' ? (
                <div className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    {activeSections.map((section) => (
                      <Card
                        key={section.key}
                        role="button"
                        tabIndex={0}
                        onClick={() => handleSectionSelect(section)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            handleSectionSelect(section);
                          }
                        }}
                        className="rounded-2xl border-border/70 bg-background/90 shadow-sm cursor-pointer transition hover:-translate-y-0.5 hover:shadow-md"
                      >
                        <CardHeader className="pb-2">
                          <CardTitle className="text-base font-semibold text-foreground">
                            {section.label}
                          </CardTitle>
                          {section.description ? (
                            <p className="text-sm text-muted-foreground">{section.description}</p>
                          ) : (
                            <p className="text-sm text-muted-foreground">Tap to view items</p>
                          )}
                        </CardHeader>
                        <CardContent className="flex items-center justify-between text-sm text-muted-foreground">
                          <span>Model</span>
                          <span className="rounded-full border border-border/70 bg-muted/30 px-2 py-0.5 text-[11px]">
                            View items
                          </span>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </div>
              ) : (
                <Card className="rounded-2xl border-border/70 bg-background/90 shadow-sm">
                  <CardHeader className="pb-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <CardTitle className="text-base font-semibold text-foreground">
                          {selectedSection?.label ?? 'Items'}
                        </CardTitle>
                        {selectedSection?.description ? (
                          <p className="text-sm text-muted-foreground">
                            {selectedSection.description}
                          </p>
                        ) : null}
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        className="rounded-lg shadow-sm"
                        onClick={() =>
                          updateSearch({
                            step: 'model',
                            location: selectedLocation?.meta.ZUID ?? null,
                            model: null,
                            scope: selectedScope
                          })
                        }
                      >
                        Back to models
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {!selectedSection && (
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Loader2 className="size-4 animate-spin" />
                        Restoring your item list...
                      </div>
                    )}

                    {selectedSection && (
                      <>
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="min-w-[260px] flex-1">
                            <SearchField
                              value={itemSearch}
                              onChange={setItemSearch}
                              placeholder={`Search ${selectedSection.label.toLowerCase()}...`}
                            />
                          </div>
                        </div>
                        {!contentReady && (
                          <div className="flex items-center gap-2 text-sm text-muted-foreground">
                            <Loader2 className="size-4 animate-spin" />
                            Preparing content list...
                          </div>
                        )}

                        {contentReady && !sectionHasScopeValue && (
                          <div className="rounded-lg border border-dashed border-border/70 bg-muted/20 p-4 text-sm text-muted-foreground">
                            {sectionScope === 'division'
                              ? 'This location has no division assigned.'
                              : sectionScope === 'territory'
                                ? 'This location has no territory assigned.'
                                : 'Missing property scope for this content.'}
                          </div>
                        )}

                        {sectionReady && contentQuery.isLoading && (
                          <div className="flex items-center gap-2 text-sm text-muted-foreground">
                            <Loader2 className="size-4 animate-spin" />
                            Loading {selectedSection.label.toLowerCase()}...
                          </div>
                        )}

                        {sectionReady && !contentQuery.isLoading && contentQuery.isError && (
                          <div className="rounded-lg border border-dashed border-border/70 bg-muted/20 p-4 text-sm text-muted-foreground">
                            Unable to load {selectedSection.label.toLowerCase()}.
                          </div>
                        )}

                        {sectionReady &&
                          !contentQuery.isLoading &&
                          !contentQuery.isError &&
                          (contentQuery.data?.data ?? []).length === 0 && (
                            <div className="rounded-lg border border-dashed border-border/70 bg-muted/20 p-4 text-sm text-muted-foreground">
                              No {selectedSection.label.toLowerCase()} items found.
                            </div>
                          )}

                        {sectionReady &&
                          !contentQuery.isLoading &&
                          !contentQuery.isError &&
                          (contentQuery.data?.data ?? []).length > 0 && (() => {
                            const items = contentQuery.data?.data ?? [];
                            const searchText = itemSearch.trim().toLowerCase();
                            const displayItems = searchText
                              ? items.filter((item) => resolveContentSearchText(item).includes(searchText))
                              : items;
                            const meta = contentQuery.data?._meta;
                            const totalItems =
                              typeof meta?.totalItems === 'number'
                                ? meta.totalItems
                                : Number(meta?.totalItems);
                            const totalPages =
                              typeof meta?.pages === 'number'
                                ? meta.pages
                                : Number.isFinite(totalItems)
                                  ? Math.max(1, Math.ceil(totalItems / ITEMS_PER_PAGE))
                                  : undefined;
                            const currentPage =
                              typeof meta?.page === 'number'
                                ? meta.page
                                : (pageBySection[selectedSection.key] ?? 0) + 1;
                            const canPrev = sectionReady && currentPage > 1;
                            const canNext =
                              sectionReady &&
                              (typeof totalPages === 'number'
                                ? currentPage < totalPages
                                : items.length === ITEMS_PER_PAGE);
                            return (
                              <div className="space-y-2">
                                {displayItems.map((item) => {
                                  const title = resolveContentTitle(item);
                                  const subtitle = resolveContentSubtitle(item);
                                  const fallbackModelZuid = selectedSection.modelZuid ?? null;
                                  const canOpen = Boolean(
                                    (resolveContentModelZuid(item) ?? fallbackModelZuid) &&
                                      resolveItemZuid(
                                        item,
                                        META_ITEM_ZUID_SECTIONS.has(selectedSection.key)
                                      )
                                  );
                                  return (
                                    <SelectionRowButton
                                      key={item.meta?.ZUID ?? title}
                                      title={title}
                                      subtitle={subtitle}
                                      disabled={!canOpen}
                                      kind="content"
                                      onClick={() => handleItemOpen(selectedSection, item)}
                                    />
                                  );
                                })}
                                {searchText && displayItems.length === 0 && (
                                  <div className="rounded-lg border border-dashed border-border/70 bg-muted/20 p-4 text-sm text-muted-foreground">
                                    No results for “{itemSearch.trim()}”.
                                  </div>
                                )}
                                <PaginationControls
                                  currentPage={currentPage}
                                  totalPages={typeof totalPages === 'number' ? totalPages : currentPage}
                                  disablePrev={!canPrev || contentQuery.isFetching}
                                  disableNext={!canNext || contentQuery.isFetching}
                                  onPrev={() =>
                                    setPageBySection((prev) => ({
                                      ...prev,
                                      [selectedSection.key]: Math.max(
                                        0,
                                        (prev[selectedSection.key] ?? 0) - 1
                                      )
                                    }))
                                  }
                                  onNext={() =>
                                    setPageBySection((prev) => ({
                                      ...prev,
                                      [selectedSection.key]: (prev[selectedSection.key] ?? 0) + 1
                                    }))
                                  }
                                />
                              </div>
                            );
                          })()}
                      </>
                    )}
                  </CardContent>
                </Card>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
