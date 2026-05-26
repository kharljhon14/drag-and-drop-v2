import { useQuery } from '@tanstack/react-query';
import { createFileRoute, useNavigate, useRouterState } from '@tanstack/react-router';
import { ArrowLeft, ExternalLink, Loader2, Plus, Search, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import agent from '@/api/agent';
import { Button } from '@/components/ui/button';
import { DeleteConfirmDialog } from '@/components/ui/delete-confirm-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useGetUser } from '@/hooks/api/auth/use-get-user';
import { useGetModels } from '@/hooks/api/models/use-get-models';
import { appToast } from '@/hooks/use-app-toast';
import { useTheme } from '@/hooks/use-theme';
import { DEFAULT_INSTANCE_ID } from '@/lib/instance-config';
import { buildHtmlFromLayoutTree, buildLayoutTreeFromCanvas } from '@/lib/layout-serializer';
import {
  buildTemplateBasePath,
  buildTemplateFilePath,
  collectTemplateEntries,
  getTemplateMetaEntries,
  SELECTED_PROPERTY_STORAGE_KEY,
  type TemplateMeta
} from '@/lib/pvl-templates';
import { clearAuthCookies } from '@/lib/utils';
import { generateZuid, ZUID_PREFIX } from '@/lib/zuid';
import type { Model } from '@/types/model';

export const Route = createFileRoute('/pvl/templates')({
  component: TemplateLibraryRoute
});

type TemplateCreateModelCategory =
  | 'about-us'
  | 'stories'
  | 'events'
  | 'informational'
  | 'services'
  | 'volunteers'
  | 'location'
  | 'division'
  | 'territory';

type TemplateCreateModelOption = {
  modelZuid: string;
  category: TemplateCreateModelCategory;
  label: string;
};

const TEMPLATE_CREATE_MODEL_CATEGORY_ORDER: TemplateCreateModelCategory[] = [
  'about-us',
  'stories',
  'events',
  'informational',
  'services',
  'volunteers',
  'location',
  'division',
  'territory'
];

const TEMPLATE_CREATE_MODEL_CATEGORY_LABELS: Record<TemplateCreateModelCategory, string> = {
  'about-us': 'About Us',
  stories: 'Stories',
  events: 'Events',
  informational: 'Informational',
  services: 'Services',
  volunteers: 'Volunteers',
  location: 'Location',
  division: 'Division',
  territory: 'Territory'
};

const TEMPLATE_CREATE_MODEL_CATEGORY_RANK = new Map(
  TEMPLATE_CREATE_MODEL_CATEGORY_ORDER.map((category, index) => [category, index] as const)
);

const normalizeModelText = (value: string | undefined | null) =>
  String(value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const VOLUNTEERS_MODEL_ZUID = '6-8489c3a590-kn21jh';

const TEMPLATE_CREATE_MODEL_CATEGORY_TOKENS: Record<TemplateCreateModelCategory, string[]> = {
  'about-us': ['about us'],
  stories: ['stories', 'story'],
  events: ['events', 'event'],
  informational: ['informational pages', 'informational', 'information'],
  services: ['services', 'service'],
  volunteers: ['volunteers', 'volunteer'],
  location: ['locations', 'location', 'property'],
  division: ['divisions', 'division'],
  territory: ['territories', 'territory']
};

const getCategoryMatchScore = (model: Model, category: TemplateCreateModelCategory) => {
  const label = normalizeModelText(model.label);
  const name = normalizeModelText(model.name);
  const tokens = TEMPLATE_CREATE_MODEL_CATEGORY_TOKENS[category];

  let bestScore = 0;
  tokens.forEach((token) => {
    if (label === token) bestScore = Math.max(bestScore, 120);
    else if (name === token) bestScore = Math.max(bestScore, 110);
    else if (label.startsWith(token)) bestScore = Math.max(bestScore, 100);
    else if (name.startsWith(token)) bestScore = Math.max(bestScore, 90);
    else if (label.includes(token)) bestScore = Math.max(bestScore, 80);
    else if (name.includes(token)) bestScore = Math.max(bestScore, 70);
  });

  if (model.type === 'dataset') bestScore += 5;
  return bestScore;
};

const getTemplateCreateModelCategory = (model: Model): TemplateCreateModelCategory | null => {
  if (model.ZUID === VOLUNTEERS_MODEL_ZUID) return 'volunteers';

  const tokens = `${normalizeModelText(model.label)} ${normalizeModelText(model.name)}`.trim();
  if (!tokens) return null;

  if (tokens.includes('about us')) return 'about-us';
  if (tokens.includes('stories') || tokens.includes('story')) return 'stories';
  if (tokens.includes('events') || tokens.includes('event')) return 'events';
  if (tokens.includes('informational')) return 'informational';
  if (tokens.includes('services') || tokens.includes('service')) return 'services';
  if (tokens.includes('volunteers') || tokens.includes('volunteer')) return 'volunteers';
  if (tokens.includes('locations') || tokens.includes('location') || tokens.includes('property')) {
    return 'location';
  }
  if (tokens.includes('divisions') || tokens.includes('division')) return 'division';
  if (tokens.includes('territories') || tokens.includes('territory')) return 'territory';

  return null;
};

const getTemplateCreateCategoryFromText = (
  value: string | undefined | null
): TemplateCreateModelCategory | null => {
  const normalized = normalizeModelText(value);
  if (!normalized) return null;

  for (const category of TEMPLATE_CREATE_MODEL_CATEGORY_ORDER) {
    const tokens = TEMPLATE_CREATE_MODEL_CATEGORY_TOKENS[category];
    if (tokens.some((token) => normalized.includes(token))) {
      return category;
    }
  }

  return null;
};

function TemplateLibraryRoute() {
  const navigate = useNavigate();
  const location = useRouterState({
    select: (state) => state.location
  });
  const [search, setSearch] = useState('');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [selectedTemplateCategories, setSelectedTemplateCategories] = useState<
    TemplateCreateModelCategory[]
  >([]);
  const [editingTemplateCategories, setEditingTemplateCategories] = useState<
    TemplateCreateModelCategory[]
  >([]);
  const [editingTemplateName, setEditingTemplateName] = useState('');
  const [editingTemplateZuid, setEditingTemplateZuid] = useState('');
  const [isEditTemplateModelsOpen, setIsEditTemplateModelsOpen] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [editModelsError, setEditModelsError] = useState<string | null>(null);
  const [isCreatingTemplate, setIsCreatingTemplate] = useState(false);
  const [isSavingTemplateModels, setIsSavingTemplateModels] = useState(false);
  const [templateToDelete, setTemplateToDelete] = useState<{
    zuid: string;
    name: string;
    basePath: string;
  } | null>(null);
  const [deleteTemplateError, setDeleteTemplateError] = useState<string | null>(null);
  const [isDeletingTemplate, setIsDeletingTemplate] = useState(false);
  const userQuery = useGetUser();
  const modelsQuery = useGetModels(DEFAULT_INSTANCE_ID);
  const { isDark, toggleTheme } = useTheme();
  const userData = userQuery.data?.data;
  const firstName = userData?.firstName ?? 'Guest';
  const lastName = userData?.lastName ?? '';
  const userEmail = userData?.email ?? '';
  const userInitial = firstName ? firstName[0]?.toUpperCase() : 'G';
  const displayName = `${firstName} ${lastName}`.trim() || 'Guest';

  const viewsQuery = useQuery({
    enabled: Boolean(DEFAULT_INSTANCE_ID),
    queryKey: ['template-library-views', DEFAULT_INSTANCE_ID],
    queryFn: () => agent.views.getViews(DEFAULT_INSTANCE_ID),
    staleTime: 1000 * 60
  });

  const templateEntries = useMemo(() => {
    if (!viewsQuery.data?.data) return [];
    return collectTemplateEntries(viewsQuery.data.data);
  }, [viewsQuery.data]);
  const templateModelOptions = useMemo<TemplateCreateModelOption[]>(() => {
    const models = modelsQuery.data?.data ?? [];
    const winnersByCategory = new Map<
      TemplateCreateModelCategory,
      { model: Model; score: number }
    >();

    models.forEach((model) => {
        const category = getTemplateCreateModelCategory(model);
        if (!category) return;
        const score = getCategoryMatchScore(model, category);
        const current = winnersByCategory.get(category);
        if (!current) {
          winnersByCategory.set(category, { model, score });
          return;
        }
        if (score > current.score) {
          winnersByCategory.set(category, { model, score });
          return;
        }
        if (score === current.score) {
          const nextLabel = model.label.toLowerCase();
          const currentLabel = current.model.label.toLowerCase();
          if (nextLabel < currentLabel) {
            winnersByCategory.set(category, { model, score });
          }
        }
      });

    return Array.from(winnersByCategory.entries())
      .map(([category, entry]) => ({
        modelZuid: entry.model.ZUID,
        category,
        label: TEMPLATE_CREATE_MODEL_CATEGORY_LABELS[category]
      }))
      .sort((left, right) => {
        const leftRank = TEMPLATE_CREATE_MODEL_CATEGORY_RANK.get(left.category) ?? Number.MAX_SAFE_INTEGER;
        const rightRank = TEMPLATE_CREATE_MODEL_CATEGORY_RANK.get(right.category) ?? Number.MAX_SAFE_INTEGER;
        if (leftRank !== rightRank) return leftRank - rightRank;
        return left.label.localeCompare(right.label);
      });
  }, [modelsQuery.data]);

  const defaultCreateTemplateCategorySelections = useMemo(() => {
    const locationModel = templateModelOptions.find((option) => option.category === 'location');
    if (locationModel) return [locationModel.category];
    const firstOption = templateModelOptions[0];
    return firstOption ? [firstOption.category] : [];
  }, [templateModelOptions]);

  const templateModelOptionByCategory = useMemo(
    () =>
      new Map(
        templateModelOptions.map((option) => [option.category, option] as const)
      ),
    [templateModelOptions]
  );
  const modelLabelByZuid = useMemo(
    () =>
      new Map(
        (modelsQuery.data?.data ?? []).map((model) => [model.ZUID, model.label] as const)
      ),
    [modelsQuery.data]
  );

  const filteredTemplates = useMemo(() => {
    const value = search.trim().toLowerCase();
    if (!value) return templateEntries;
    return templateEntries.filter(
      (entry) =>
        entry.name.toLowerCase().includes(value) ||
        entry.templateKey.toLowerCase().includes(value) ||
        entry.zuid.toLowerCase().includes(value)
    );
  }, [search, templateEntries]);

  useEffect(() => {
    const rawSearch = location.search;
    const params = new URLSearchParams(
      typeof rawSearch === 'string'
        ? rawSearch.startsWith('?')
          ? rawSearch.slice(1)
          : rawSearch
        : ''
    );
    const createValue = params.get('create')?.toLowerCase();
    if (createValue === '1' || createValue === 'true') {
      setIsCreateOpen(true);
      setSelectedTemplateCategories(defaultCreateTemplateCategorySelections);
      setCreateError(null);
    }
  }, [defaultCreateTemplateCategorySelections, location.search]);

  useEffect(() => {
    if (selectedTemplateCategories.length === 0 && defaultCreateTemplateCategorySelections.length > 0) {
      setSelectedTemplateCategories(defaultCreateTemplateCategorySelections);
    }
  }, [defaultCreateTemplateCategorySelections, selectedTemplateCategories.length]);

  const handleCreateTemplate = async () => {
    const nextTemplateName = templateName.trim();
    if (!nextTemplateName) {
      setCreateError('Starter layout name is required.');
      return;
    }

    if (templateModelOptions.length === 0) {
      setCreateError('No allowed models were found for this instance.');
      return;
    }
    const selectedModels = Array.from(
      new Set(
        selectedTemplateCategories
          .map((category) => templateModelOptionByCategory.get(category)?.modelZuid ?? '')
          .filter(Boolean)
      )
    );
    if (selectedModels.length === 0) {
      setCreateError('Select at least one model.');
      return;
    }
    setCreateError(null);
    setIsCreatingTemplate(true);
    try {
      const viewsResponse = await agent.views.getViews(DEFAULT_INSTANCE_ID);
      const viewMap = new Map(viewsResponse.data.map((view) => [view.fileName, view]));

      let templateZuid = generateZuid(ZUID_PREFIX.pvl_template_file);
      let basePath = buildTemplateBasePath(templateZuid);
      let jsonPath = buildTemplateFilePath(basePath, 'json');
      let zhtmlPath = buildTemplateFilePath(basePath, 'zhtml');

      while (viewMap.has(jsonPath) || viewMap.has(zhtmlPath)) {
        templateZuid = generateZuid(ZUID_PREFIX.pvl_template_file);
        basePath = buildTemplateBasePath(templateZuid);
        jsonPath = buildTemplateFilePath(basePath, 'json');
        zhtmlPath = buildTemplateFilePath(basePath, 'zhtml');
      }

      const metaPath = buildTemplateFilePath(basePath, 'meta');
      const existingMetaView = viewMap.get(metaPath);
      const existingMetaEntries = getTemplateMetaEntries(viewsResponse.data);
      const layoutTree = buildLayoutTreeFromCanvas([]);
      const jsonCode = JSON.stringify(layoutTree);
      const zhtmlCode = buildHtmlFromLayoutTree(layoutTree);
      const metaPayload: TemplateMeta = {
        zuid: templateZuid,
        name: nextTemplateName,
        thumbnail: '',
        availableToModels: selectedModels
      };
      const metaCode = JSON.stringify([...existingMetaEntries, metaPayload]);

      await agent.views.createView(DEFAULT_INSTANCE_ID, jsonPath, jsonCode, 'ajax-json');
      await agent.views.createView(DEFAULT_INSTANCE_ID, zhtmlPath, zhtmlCode, 'ajax-html');
      if (existingMetaView?.ZUID) {
        await agent.views.updateView(DEFAULT_INSTANCE_ID, existingMetaView.ZUID, metaCode);
      } else {
        await agent.views.createView(DEFAULT_INSTANCE_ID, metaPath, metaCode, 'ajax-json');
      }

      if (typeof window !== 'undefined') {
        window.sessionStorage.removeItem(SELECTED_PROPERTY_STORAGE_KEY);
      }

      setIsCreateOpen(false);
      setTemplateName('');
      setSelectedTemplateCategories(defaultCreateTemplateCategorySelections);
      setSearch('');
      setCreateError(null);
      await viewsQuery.refetch();
      appToast.success('Starter layout created');
    } catch (error) {
      setCreateError(error instanceof Error ? error.message : 'Unable to create starter layout.');
    } finally {
      setIsCreatingTemplate(false);
    }
  };

  const openEditTemplateModels = (entry: (typeof filteredTemplates)[number]) => {
    const selected = new Set<TemplateCreateModelCategory>();
    const optionsByValue = new Map(
      templateModelOptions.map((option) => [option.modelZuid, option] as const)
    );
    const modelValues = entry.meta?.availableToModels ?? [];

    modelValues.forEach((value) => {
      const trimmedValue = String(value ?? '').trim();
      if (!trimmedValue) return;
      const matchedOption = optionsByValue.get(trimmedValue);
      const inferredCategory =
        matchedOption?.category
        ?? getTemplateCreateCategoryFromText(trimmedValue);
      if (!inferredCategory) return;
      selected.add(inferredCategory);
    });

    if (selected.size === 0) {
      defaultCreateTemplateCategorySelections.forEach((category) => selected.add(category));
    }

    setEditingTemplateZuid(entry.zuid);
    setEditingTemplateName(entry.name);
    setEditingTemplateCategories(Array.from(selected));
    setEditModelsError(null);
    setIsEditTemplateModelsOpen(true);
  };

  const handleSaveTemplateModels = async () => {
    if (!editingTemplateZuid) return;
    const nextTemplateName = editingTemplateName.trim();
    if (!nextTemplateName) {
      setEditModelsError('Starter layout name is required.');
      return;
    }

    const selectedModels = Array.from(
      new Set(
        editingTemplateCategories
          .map((category) => templateModelOptionByCategory.get(category)?.modelZuid ?? '')
          .filter(Boolean)
      )
    );
    if (selectedModels.length === 0) {
      setEditModelsError('Select at least one model.');
      return;
    }

    setEditModelsError(null);
    setIsSavingTemplateModels(true);
    try {
      const viewsResponse = await agent.views.getViews(DEFAULT_INSTANCE_ID);
      const viewMap = new Map(viewsResponse.data.map((view) => [view.fileName, view]));
      const metaPath = buildTemplateFilePath('', 'meta');
      const existingMetaView = viewMap.get(metaPath);
      const existingMetaEntries = getTemplateMetaEntries(viewsResponse.data);
      const existingMeta = existingMetaEntries.find((meta) => meta.zuid === editingTemplateZuid);
      const editingTemplate = templateEntries.find((entry) => entry.zuid === editingTemplateZuid);
      const fallbackMeta = existingMeta ?? editingTemplate?.meta;
      const nextMetaEntry: TemplateMeta = {
        zuid: editingTemplateZuid,
        name: nextTemplateName,
        thumbnail: fallbackMeta?.thumbnail ?? '',
        availableToModels: selectedModels,
        ...(fallbackMeta?.availableToModelNames
          ? { availableToModelNames: fallbackMeta.availableToModelNames }
          : {})
      };
      const nextMetaEntries = existingMeta
        ? existingMetaEntries.map((meta) => (meta.zuid === editingTemplateZuid ? nextMetaEntry : meta))
        : [...existingMetaEntries, nextMetaEntry];
      const nextMetaCode = JSON.stringify(nextMetaEntries);

      if (existingMetaView?.ZUID) {
        await agent.views.updateView(DEFAULT_INSTANCE_ID, existingMetaView.ZUID, nextMetaCode);
      } else {
        await agent.views.createView(DEFAULT_INSTANCE_ID, metaPath, nextMetaCode, 'ajax-json');
      }

      await viewsQuery.refetch();
      setIsEditTemplateModelsOpen(false);
      setEditingTemplateZuid('');
      setEditingTemplateName('');
      setEditingTemplateCategories([]);
      setEditModelsError(null);
      appToast.success('Starter layout updated');
    } catch (error) {
      setEditModelsError(error instanceof Error ? error.message : 'Unable to update starter layout models.');
    } finally {
      setIsSavingTemplateModels(false);
    }
  };

  const openDeleteTemplateDialog = (entry: (typeof filteredTemplates)[number]) => {
    setTemplateToDelete({
      zuid: entry.zuid,
      name: entry.name,
      basePath: entry.basePath
    });
    setDeleteTemplateError(null);
  };

  const handleDeleteTemplate = async () => {
    if (!templateToDelete) return;

    setDeleteTemplateError(null);
    setIsDeletingTemplate(true);
    try {
      const viewsResponse = await agent.views.getViews(DEFAULT_INSTANCE_ID);
      const viewMap = new Map(viewsResponse.data.map((view) => [view.fileName, view]));

      const jsonPath = buildTemplateFilePath(templateToDelete.basePath, 'json');
      const zhtmlPath = buildTemplateFilePath(templateToDelete.basePath, 'zhtml');
      const metaPath = buildTemplateFilePath('', 'meta');

      const jsonView = viewMap.get(jsonPath);
      const zhtmlView = viewMap.get(zhtmlPath);
      const viewsToDelete = [jsonView, zhtmlView].filter((view): view is NonNullable<typeof view> =>
        Boolean(view?.ZUID)
      );
      await Promise.all(
        viewsToDelete.map((view) => agent.views.deleteView(DEFAULT_INSTANCE_ID, view.ZUID))
      );

      const existingMetaView = viewMap.get(metaPath);
      const existingMetaEntries = getTemplateMetaEntries(viewsResponse.data);
      const nextMetaEntries = existingMetaEntries.filter((meta) => meta.zuid !== templateToDelete.zuid);
      const nextMetaCode = JSON.stringify(nextMetaEntries);
      if (existingMetaView?.ZUID) {
        await agent.views.updateView(DEFAULT_INSTANCE_ID, existingMetaView.ZUID, nextMetaCode);
      } else {
        await agent.views.createView(DEFAULT_INSTANCE_ID, metaPath, nextMetaCode, 'ajax-json');
      }

      if (editingTemplateZuid === templateToDelete.zuid) {
        setIsEditTemplateModelsOpen(false);
        setEditingTemplateZuid('');
        setEditingTemplateName('');
        setEditingTemplateCategories([]);
        setEditModelsError(null);
      }

      await viewsQuery.refetch();
      setTemplateToDelete(null);
      appToast.success('Starter layout deleted');
    } catch (error) {
      setDeleteTemplateError(
        error instanceof Error ? error.message : 'Unable to delete starter layout.'
      );
    } finally {
      setIsDeletingTemplate(false);
    }
  };

  const handleBackToPropertySelection = () => {
    if (typeof window !== 'undefined') {
      window.location.assign('/?step=location');
      return;
    }
    navigate({ to: '/' });
  };

  const handleLogout = () => {
    clearAuthCookies();
    navigate({ to: '/login', replace: true });
  };
  const editingTemplateEntry = templateEntries.find((entry) => entry.zuid === editingTemplateZuid);

  return (
    <div className="min-h-screen bg-background text-foreground">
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
                Starter Layouts
              </h1>
            </div>
            <div className="flex gap-2 md:justify-end">
              <Button
                type="button"
                variant="secondary"
                className="rounded-lg"
                onClick={() => {
                  setIsCreateOpen(true);
                  setSelectedTemplateCategories(defaultCreateTemplateCategorySelections);
                  setCreateError(null);
                }}
              >
                <Plus className="mr-2 size-4" />
                Create starter layout
              </Button>
              <Button
                type="button"
                variant="outline"
                className="rounded-lg"
                onClick={handleBackToPropertySelection}
              >
                <ArrowLeft className="mr-2 size-4" />
                Back to properties
              </Button>
            </div>
          </div>

          <div className="rounded-xl border border-border/70 bg-background/80 p-4 shadow-sm">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search starter layouts by name, key, or ZUID..."
                className="pl-9"
              />
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {filteredTemplates.length} shown / {templateEntries.length} total
            </p>
          </div>

          {viewsQuery.isLoading && (
            <div className="flex items-center gap-2 rounded-xl border border-border/70 bg-background/80 p-4 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Loading starter layouts...
            </div>
          )}

          {viewsQuery.isError && (
            <div className="rounded-xl border border-red-300/70 bg-red-50/40 p-4 text-sm text-red-700">
              Failed to load starter layouts. Try refreshing.
            </div>
          )}

          {!viewsQuery.isLoading && !viewsQuery.isError && filteredTemplates.length === 0 && (
            <div className="rounded-xl border border-border/70 bg-background/80 p-6 text-sm text-muted-foreground">
              No starter layouts found.
            </div>
          )}

          {!viewsQuery.isLoading && !viewsQuery.isError && filteredTemplates.length > 0 && (
            <div className="overflow-hidden rounded-xl border border-border/70 bg-background/80 shadow-sm">
              <div className="divide-y divide-border/70">
                {filteredTemplates.map((entry) => (
                  (() => {
                    const modelZuids =
                      entry.meta?.availableToModels?.length
                        ? entry.meta.availableToModels
                        : entry.modelZuid
                          ? [entry.modelZuid]
                          : [];
                    const modelLabels = Array.from(
                      new Set(
                        modelZuids
                          .map((modelZuid) => {
                            const fromMeta = entry.meta?.availableToModelNames?.[modelZuid];
                            const fromMap = modelLabelByZuid.get(modelZuid);
                            return String(fromMeta ?? fromMap ?? modelZuid).trim();
                          })
                          .filter(Boolean)
                      )
                    );

                    return (
                      <div
                        key={entry.basePath}
                        className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 space-y-2">
                          <p className="truncate text-sm font-semibold text-foreground">{entry.name}</p>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {modelLabels.length > 0 ? (
                              <>
                                {modelLabels.map((label) => (
                                  <span
                                    key={`${entry.basePath}-${label}`}
                                    className="inline-flex items-center rounded-full border border-border/70 bg-muted/40 px-2 py-0.5 text-[11px] font-medium text-muted-foreground"
                                  >
                                    {label}
                                  </span>
                                ))}
                              </>
                            ) : (
                              <span className="inline-flex items-center rounded-full border border-dashed border-border/70 bg-muted/20 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                                No models set
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => openEditTemplateModels(entry)}
                          >
                            Edit name & models
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              navigate({
                                to: '/pvl/$templateZuid',
                                params: { templateZuid: entry.zuid }
                              })
                            }
                          >
                            <ExternalLink className="mr-2 size-4" />
                            Open in editor
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="text-red-600 hover:text-red-700"
                            disabled={isDeletingTemplate}
                            onClick={() => {
                              openDeleteTemplateDialog(entry);
                            }}
                          >
                            <Trash2 className="mr-2 size-4" />
                            Delete
                          </Button>
                        </div>
                      </div>
                    );
                  })()
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
      <Dialog
        open={isCreateOpen}
        onOpenChange={(nextOpen) => {
          if (isCreatingTemplate && !nextOpen) return;
          setIsCreateOpen(nextOpen);
          if (!nextOpen) {
            setTemplateName('');
            setSelectedTemplateCategories(defaultCreateTemplateCategorySelections);
            setCreateError(null);
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Create Starter Layout</DialogTitle>
            <DialogDescription>
              Create an empty starter layout and open it in the editor.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Input
              value={templateName}
              onChange={(event) => setTemplateName(event.target.value)}
              placeholder="Starter layout name"
              disabled={isCreatingTemplate}
              autoFocus
            />
            <div className="space-y-2 rounded-lg border border-border/70 bg-muted/30 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Available To Models
              </p>
              <div className="space-y-2">
                {(modelsQuery.isLoading || modelsQuery.isFetching) && (
                  <p className="text-sm text-muted-foreground">Loading models...</p>
                )}
                {!modelsQuery.isLoading &&
                  !modelsQuery.isFetching &&
                  templateModelOptions.length === 0 && (
                    <p className="text-sm text-muted-foreground">No allowed models found.</p>
                  )}
                {templateModelOptions.map((option) => {
                  const checked = selectedTemplateCategories.includes(option.category);
                  return (
                    <label
                      key={option.modelZuid}
                      className="flex items-center gap-2 text-sm text-foreground"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={isCreatingTemplate}
                        onChange={(event) => {
                          const isChecked = event.target.checked;
                          setSelectedTemplateCategories((previous) =>
                            isChecked
                              ? Array.from(new Set([...previous, option.category]))
                              : previous.filter((category) => category !== option.category)
                          );
                        }}
                        className="size-4 rounded border-border/70 text-primary"
                      />
                      <span>{option.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
            {createError && <p className="text-sm text-red-600">{createError}</p>}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setIsCreateOpen(false);
                setTemplateName('');
                setSelectedTemplateCategories(defaultCreateTemplateCategorySelections);
                setCreateError(null);
              }}
              disabled={isCreatingTemplate}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => {
                void handleCreateTemplate();
              }}
              disabled={isCreatingTemplate}
            >
              {isCreatingTemplate ? 'Creating...' : 'Create starter layout'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={isEditTemplateModelsOpen}
        onOpenChange={(nextOpen) => {
          if (isSavingTemplateModels && !nextOpen) return;
          setIsEditTemplateModelsOpen(nextOpen);
          if (!nextOpen) {
            setEditingTemplateZuid('');
            setEditingTemplateName('');
            setEditingTemplateCategories([]);
            setEditModelsError(null);
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Starter Layout</DialogTitle>
            <DialogDescription>
              {editingTemplateEntry
                ? `Update the name and available models for "${editingTemplateEntry.name}".`
                : 'Update the name and available models for this starter layout.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Starter Layout Name
              </p>
              <Input
                value={editingTemplateName}
                onChange={(event) => setEditingTemplateName(event.target.value)}
                placeholder="Starter layout name"
                disabled={isSavingTemplateModels}
                autoFocus
              />
            </div>
            <div className="space-y-2 rounded-lg border border-border/70 bg-muted/30 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Available To Models
              </p>
              <div className="space-y-2">
                {(modelsQuery.isLoading || modelsQuery.isFetching) && (
                  <p className="text-sm text-muted-foreground">Loading models...</p>
                )}
                {!modelsQuery.isLoading &&
                  !modelsQuery.isFetching &&
                  templateModelOptions.length === 0 && (
                    <p className="text-sm text-muted-foreground">No allowed models found.</p>
                  )}
                {templateModelOptions.map((option) => {
                  const checked = editingTemplateCategories.includes(option.category);
                  return (
                    <label
                      key={option.category}
                      className="flex items-center gap-2 text-sm text-foreground"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={isSavingTemplateModels}
                        onChange={(event) => {
                          const isChecked = event.target.checked;
                          setEditingTemplateCategories((previous) =>
                            isChecked
                              ? Array.from(new Set([...previous, option.category]))
                              : previous.filter((category) => category !== option.category)
                          );
                        }}
                        className="size-4 rounded border-border/70 text-primary"
                      />
                      <span>{option.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
            {editModelsError && <p className="text-sm text-red-600">{editModelsError}</p>}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setIsEditTemplateModelsOpen(false);
                setEditingTemplateZuid('');
                setEditingTemplateName('');
                setEditingTemplateCategories([]);
                setEditModelsError(null);
              }}
              disabled={isSavingTemplateModels}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => {
                void handleSaveTemplateModels();
              }}
              disabled={isSavingTemplateModels}
            >
              {isSavingTemplateModels ? 'Saving...' : 'Save changes'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <DeleteConfirmDialog
        open={Boolean(templateToDelete)}
        onOpenChange={(nextOpen) => {
          if (isDeletingTemplate && !nextOpen) return;
          if (nextOpen) return;
          setTemplateToDelete(null);
          setDeleteTemplateError(null);
        }}
        title="Delete Starter Layout"
        description={
          <>
            Delete <span className="font-semibold">{templateToDelete?.name ?? 'this starter layout'}</span>? This cannot be
            undone.
          </>
        }
        confirmLabel="Delete starter layout"
        pendingLabel="Deleting..."
        error={deleteTemplateError}
        isPending={isDeletingTemplate}
        onConfirm={() => {
          void handleDeleteTemplate();
        }}
      />
    </div>
  );
}
