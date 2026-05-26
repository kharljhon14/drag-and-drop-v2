import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ExternalLink } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import agent from '@/api/agent';
import { MEDIA_ELEMENTS, TEXT_ELEMENTS } from '@/const';
import { useCurrentInstance } from '@/hooks/api/accounts/use-current-instance';
import { useGetUser } from '@/hooks/api/auth/use-get-user';
import { useGetBlocks } from '@/hooks/api/blocks/use-get-blocks';
import { useCurrentItem } from '@/hooks/api/items/use-current-item';
import { useGetlayouts } from '@/hooks/api/layouts/use-get-layouts';
import { useCurrentModel } from '@/hooks/api/models/use-current-model';
import { usePreviewKey } from '@/hooks/api/settings/use-get-preview-key';
import { useGetViews } from '@/hooks/api/views/use-get-views';
import { useActiveDragElement } from '@/hooks/drag-and-drop/use-active-drag-element';
import { useCanvasElements } from '@/hooks/drag-and-drop/use-canvas-elements';
import { useDraggableBlocks } from '@/hooks/drag-and-drop/use-draggable-blocks';
import { useTemplateLayoutAction } from '@/hooks/drag-and-drop/use-template-layout-action';
import { appToast } from '@/hooks/use-app-toast';
import { useLibrarySearch } from '@/hooks/use-library-search';
import { hasParsley } from '@/lib/content-html';
import { buildHtmlFromLayoutTree, buildLayoutTreeFromCanvas } from '@/lib/layout-serializer';
import { buildParsleyPreviewKey, fetchParsleyPreview } from '@/lib/parsley-preview';
import { getScopeForModelZuid, PROPERTY_MODEL_ZUIDS } from '@/lib/property-models';
import {
  buildTemplateBasePath,
  buildTemplateFilePath,
  canTemplateEntryBeUsedForModel,
  canTemplateEntryBeUsedForScope,
  canTemplateEntryBeUsedForTerritory,
  collectTemplateEntries,
  getStoredTemplateBasePath,
  getTemplateMetaEntries,
  parseStoredPropertySelection,
  resolveTemplateAvailableModels,
  setStoredTemplateBasePath,
  type TemplateMeta
} from '@/lib/pvl-templates';
import { cn } from '@/lib/utils';
import { generateZuid, ZUID_PREFIX } from '@/lib/zuid';

import DraggableElement from '../drag-and-drop/draggable-element';
import { Button } from '../ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '../ui/dialog';
import { Input } from '../ui/input';
import { Separator } from '../ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs';
import LayoutColumnsAndDesigns from './layout-columns-designs';

const extractZuid = (value: unknown) => {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  const direct =
    record.ZUID ??
    record.zuid ??
    (record.meta && typeof record.meta === 'object'
      ? ((record.meta as Record<string, unknown>).ZUID ??
        (record.meta as Record<string, unknown>).zuid ??
        (record.meta as Record<string, unknown>).masterZuid ??
        (record.meta as Record<string, unknown>).masterZUID)
      : undefined);
  if (direct !== undefined && direct !== null) return String(direct);
  return null;
};

const parseRelationalValue = (value: unknown) => {
  if (Array.isArray(value)) {
    const extracted = value
      .map((entry) => extractZuid(entry) ?? (typeof entry === 'string' ? entry : String(entry)))
      .map((entry) => String(entry))
      .filter(Boolean);
    return extracted;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed
          .map((entry) => extractZuid(entry) ?? (typeof entry === 'string' ? entry : String(entry)))
          .map((entry) => String(entry))
          .filter(Boolean);
      }
      const extracted = extractZuid(parsed);
      if (extracted) {
        return [extracted];
      }
    } catch {
      // fall through to comma parsing
    }
    if (trimmed.includes(',')) {
      return trimmed
        .split(',')
        .map((entry) => entry.trim())
        .filter(Boolean);
    }
    return [trimmed];
  }
  if (value === null || value === undefined) return [];
  const extracted = extractZuid(value);
  if (extracted) return [extracted];
  return [String(value)];
};

const getScopeValuesFromData = (
  data: Record<string, unknown> | undefined,
  scope: 'territory' | 'division'
) => {
  const plural = `${scope}s`;
  const candidates = [
    scope,
    plural,
    `${scope}_zuid`,
    `${scope}_zuids`,
    `${scope}ZUID`,
    `${scope}ZUIDs`,
    `${scope}Id`,
    `${scope}Ids`
  ];
  const values = new Set<string>();
  candidates.forEach((key) => {
    parseRelationalValue(data?.[key]).forEach((entry) => {
      if (entry) values.add(entry);
    });
  });
  return Array.from(values);
};

const buildTemplateMetaCode = (entries: TemplateMeta[]) => JSON.stringify(entries);
const ALLOWED_STARTER_LAYOUT_ROLE_NAMES = new Set([
  'territory admin',
  'owner',
  'access admin',
  'developer'
]);

export default function LayoutObjects() {
  const { activeElement } = useActiveDragElement();
  const blocksQuery = useGetBlocks();
  const { blocks, setBlocks } = useDraggableBlocks();
  const { query, setQuery } = useLibrarySearch();
  const queryClient = useQueryClient();
  const { currentInstance } = useCurrentInstance();
  const { currentModel } = useCurrentModel();
  const { currentItem } = useCurrentItem();
  const viewsQuery = useGetViews();
  const userQuery = useGetUser();
  const usersRolesQuery = useQuery({
    enabled: Boolean(currentInstance?.zuid && userQuery.isSuccess),
    queryKey: ['instance-users-roles', currentInstance?.zuid],
    queryFn: () => agent.account.getInstanceUsersRoles(currentInstance?.zuid),
    staleTime: 1000 * 60 * 10,
    gcTime: 1000 * 60 * 30,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchOnMount: false
  });
  const currentUserRoleEntry = useMemo(() => {
    const userEmail = String(userQuery.data?.data?.email ?? '')
      .trim()
      .toLowerCase();
    const entries = usersRolesQuery.data?.data ?? [];
    if (!userEmail) return null;
    return (
      entries.find((entry) => String(entry.email ?? '').trim().toLowerCase() === userEmail) ?? null
    );
  }, [userQuery.data?.data?.email, usersRolesQuery.data]);
  const currentUserRoleZuid = useMemo(
    () => String(currentUserRoleEntry?.role?.ZUID ?? currentUserRoleEntry?.roleZUID ?? '').trim(),
    [currentUserRoleEntry]
  );
  const currentUserRoleNameFromUsersRoles = useMemo(() => {
    return String(currentUserRoleEntry?.role?.name ?? currentUserRoleEntry?.roleName ?? '')
      .trim()
      .toLowerCase();
  }, [currentUserRoleEntry]);
  const isGranularScopedRole = useMemo(() => {
    if (!currentUserRoleEntry) return false;
    const granularRoleZuid = String(currentUserRoleEntry.granularRoleZUID ?? '').trim();
    const granularRoles = Array.isArray(currentUserRoleEntry.granularRoles)
      ? currentUserRoleEntry.granularRoles
      : [];
    return Boolean(granularRoleZuid) || granularRoles.length > 0;
  }, [currentUserRoleEntry]);
  const layoutsQuery = useGetlayouts();
  const { canvasElements } = useCanvasElements();
  const { applyTemplate, isApplying } = useTemplateLayoutAction();
  const { previewKey } = usePreviewKey();
  const [activeTab, setActiveTab] = useState('elements');

  const [selectedTemplateBasePath, setSelectedTemplateBasePath] = useState('');
  const [templateName, setTemplateName] = useState('');
  const [propertyContextScope, setPropertyContextScope] = useState<
    'territory' | 'division' | 'location' | null
  >(null);
  const [territoryContextZuid, setTerritoryContextZuid] = useState('');
  const [isResolvingTerritory, setIsResolvingTerritory] = useState(false);
  const [isSavingTemplate, setIsSavingTemplate] = useState(false);
  const [templateDialogOpen, setTemplateDialogOpen] = useState(false);
  const [templateSelectOpen, setTemplateSelectOpen] = useState(false);
  const [templateSearch, setTemplateSearch] = useState('');
  const [templatesExpanded, setTemplatesExpanded] = useState(true);
  const [manageDialogOpen, setManageDialogOpen] = useState(false);
  const [editingTemplateBasePath, setEditingTemplateBasePath] = useState('');
  const [editingTemplateName, setEditingTemplateName] = useState('');
  const [isUpdatingTemplate, setIsUpdatingTemplate] = useState(false);
  const [isDeletingTemplate, setIsDeletingTemplate] = useState(false);

  useEffect(() => {
    setSelectedTemplateBasePath(getStoredTemplateBasePath());
  }, []);

  useEffect(() => {
    setStoredTemplateBasePath(selectedTemplateBasePath);
  }, [selectedTemplateBasePath]);

  useEffect(() => {
    if (blocksQuery.isSuccess && blocksQuery.data !== blocks) {
      setBlocks(blocksQuery.data);
    }
  }, [blocksQuery.isSuccess, blocksQuery.data, blocks, setBlocks]);

  useEffect(() => {
    if (activeTab !== 'blocks') return;
    if (!blocksQuery.isSuccess || blocksQuery.data.length === 0) return;
    if (!currentInstance?.randomHash) return;
    if (!previewKey) return;

    const randomHash = currentInstance.randomHash;
    const itemZuid = currentItem?.zuid;

    blocksQuery.data.forEach((block) => {
      const html = block.obj.htmlString ?? '';
      if (!hasParsley(html)) return;
      queryClient.prefetchQuery({
        queryKey: buildParsleyPreviewKey(randomHash, previewKey, itemZuid, html),
        queryFn: () => fetchParsleyPreview(html, randomHash, previewKey, itemZuid)
      });
    });
  }, [
    activeTab,
    blocksQuery.isSuccess,
    blocksQuery.data,
    currentInstance?.randomHash,
    currentItem?.zuid,
    previewKey,
    queryClient
  ]);

  useEffect(() => {
    let isActive = true;

    const resolveTerritoryContext = async () => {
      if (!currentInstance?.zuid) {
        if (isActive) setPropertyContextScope(null);
        if (isActive) setTerritoryContextZuid('');
        return;
      }

      setIsResolvingTerritory(true);
      try {
        const currentScope = getScopeForModelZuid(currentModel?.zuid);

        if (currentScope === 'territory' && currentItem?.zuid) {
          if (isActive) {
            setPropertyContextScope('territory');
            setTerritoryContextZuid(currentItem.zuid);
          }
          return;
        }

        let lookupModelZuid: string | undefined;
        let lookupItemZuid: string | undefined;
        let lookupScope: 'location' | 'division' | 'territory' | null = null;

        if ((currentScope === 'location' || currentScope === 'division') && currentItem?.zuid) {
          lookupModelZuid = currentModel?.zuid;
          lookupItemZuid = currentItem.zuid;
          lookupScope = currentScope;
        } else {
          const storedSelection = parseStoredPropertySelection();
          if (!storedSelection) {
            if (isActive) setPropertyContextScope(null);
            if (isActive) setTerritoryContextZuid('');
            return;
          }

          lookupScope = storedSelection.scope;
          if (isActive) setPropertyContextScope(lookupScope);
          if (lookupScope === 'territory') {
            if (isActive) setTerritoryContextZuid(storedSelection.location);
            return;
          }

          lookupModelZuid = PROPERTY_MODEL_ZUIDS[lookupScope];
          lookupItemZuid = storedSelection.location;
        }

        if (!lookupModelZuid || !lookupItemZuid || !lookupScope) {
          if (isActive) setPropertyContextScope(null);
          if (isActive) setTerritoryContextZuid('');
          return;
        }

        if (isActive) setPropertyContextScope(lookupScope);

        const itemResponse = await agent.item.getItem(
          currentInstance.zuid,
          lookupModelZuid,
          lookupItemZuid
        );
        const itemData = (itemResponse?.data?.data ?? undefined) as unknown as
          | Record<string, unknown>
          | undefined;

        let territoryIds = getScopeValuesFromData(itemData, 'territory');
        if (territoryIds.length === 0 && lookupScope === 'location') {
          const divisionIds = getScopeValuesFromData(itemData, 'division');
          if (divisionIds.length > 0) {
            const resolved = new Set<string>();
            await Promise.all(
              divisionIds.map(async (divisionId) => {
                try {
                  const divisionResponse = await agent.item.getItem(
                    currentInstance.zuid,
                    PROPERTY_MODEL_ZUIDS.division,
                    divisionId
                  );
                  const divisionData = (divisionResponse?.data?.data ?? undefined) as unknown as
                    | Record<string, unknown>
                    | undefined;
                  getScopeValuesFromData(divisionData, 'territory').forEach((id) =>
                    resolved.add(id)
                  );
                } catch {
                  // ignore lookup failures per division
                }
              })
            );
            territoryIds = Array.from(resolved);
          }
        }

        if (isActive) {
          setTerritoryContextZuid(territoryIds[0] ?? '');
        }
      } catch {
        if (isActive) setPropertyContextScope(null);
        if (isActive) setTerritoryContextZuid('');
      } finally {
        if (isActive) setIsResolvingTerritory(false);
      }
    };

    void resolveTerritoryContext();

    return () => {
      isActive = false;
    };
  }, [currentInstance?.zuid, currentItem?.zuid, currentModel?.zuid]);

  const templateEntries = useMemo(() => {
    if (!viewsQuery.isSuccess || !currentModel?.zuid) return [];
    if (!propertyContextScope) return [];
    return collectTemplateEntries(viewsQuery.data.data).filter(
      (entry) =>
        canTemplateEntryBeUsedForModel(entry, currentModel.zuid) &&
        canTemplateEntryBeUsedForTerritory(entry, territoryContextZuid || null) &&
        canTemplateEntryBeUsedForScope(entry, propertyContextScope)
    );
  }, [
    viewsQuery.isSuccess,
    viewsQuery.data,
    currentModel?.zuid,
    territoryContextZuid,
    propertyContextScope
  ]);

  useEffect(() => {
    if (!selectedTemplateBasePath) return;
    if (templateEntries.some((entry) => entry.basePath === selectedTemplateBasePath)) return;
    setSelectedTemplateBasePath('');
  }, [selectedTemplateBasePath, templateEntries]);

  const beginRenameTemplate = (entry: (typeof templateEntries)[number]) => {
    setEditingTemplateBasePath(entry.basePath);
    setEditingTemplateName(entry.name);
  };

  const handleRenameTemplate = async () => {
    if (!currentInstance?.zuid) return;
    if (!editingTemplateBasePath) return;
    const nextName = editingTemplateName.trim();
    if (!nextName) {
      appToast.error('Starter layout name is required');
      return;
    }

    const entry = templateEntries.find((item) => item.basePath === editingTemplateBasePath);
    if (!entry) return;

    setIsUpdatingTemplate(true);
    try {
      const viewsResponse = viewsQuery.isSuccess
        ? viewsQuery.data
        : await agent.views.getViews(currentInstance.zuid);
      const viewMap = new Map(viewsResponse.data.map((view) => [view.fileName, view]));
      const metaPath = buildTemplateFilePath(entry.basePath, 'meta');
      const existingMetaView = viewMap.get(metaPath);

      const existingMetaEntries = getTemplateMetaEntries(viewsResponse.data);
      const existingIndex = existingMetaEntries.findIndex((meta) => meta.zuid === entry.zuid);
      const existingMeta = existingIndex >= 0 ? existingMetaEntries[existingIndex] : entry.meta;
      const metaPayload: TemplateMeta = {
        zuid: entry.zuid,
        name: nextName,
        thumbnail: existingMeta?.thumbnail ?? '',
        availableToModels: existingMeta?.availableToModels?.length
          ? existingMeta.availableToModels
          : resolveTemplateAvailableModels(entry.modelZuid, propertyContextScope)
      };

      const nextMetaEntries =
        existingIndex >= 0
          ? existingMetaEntries.map((meta, index) => (index === existingIndex ? metaPayload : meta))
          : [...existingMetaEntries, metaPayload];
      const metaCode = buildTemplateMetaCode(nextMetaEntries);

      if (existingMetaView?.ZUID) {
        await agent.views.updateView(currentInstance.zuid, existingMetaView.ZUID, metaCode);
      } else {
        await agent.views.createView(currentInstance.zuid, metaPath, metaCode, 'ajax-json');
      }

      await queryClient.invalidateQueries({
        queryKey: ['view-files', currentInstance.zuid],
        exact: false,
        refetchType: 'active'
      });

      setEditingTemplateBasePath('');
      setEditingTemplateName('');
      appToast.success('Starter layout updated');
    } catch (error) {
      appToast.error(
        'Failed to update starter layout',
        error instanceof Error ? error.message : 'Please try again.'
      );
    } finally {
      setIsUpdatingTemplate(false);
    }
  };

  const handleDeleteTemplate = async (entry: (typeof templateEntries)[number]) => {
    if (!currentInstance?.zuid) return;
    const confirmed = window.confirm(`Delete starter layout "${entry.name}"? This cannot be undone.`);
    if (!confirmed) return;

    setIsDeletingTemplate(true);
    try {
      const viewsResponse = viewsQuery.isSuccess
        ? viewsQuery.data
        : await agent.views.getViews(currentInstance.zuid);
      const viewMap = new Map(viewsResponse.data.map((view) => [view.fileName, view]));
      const jsonPath = buildTemplateFilePath(entry.basePath, 'json');
      const zhtmlPath = buildTemplateFilePath(entry.basePath, 'zhtml');
      const metaPath = buildTemplateFilePath(entry.basePath, 'meta');
      const toDelete = [jsonPath, zhtmlPath].map((path) => viewMap.get(path)).filter(Boolean);

      await Promise.all(
        toDelete.map((view) => agent.views.deleteView(currentInstance.zuid, view?.ZUID ?? ''))
      );

      const existingMetaView = viewMap.get(metaPath);
      const existingMetaEntries = getTemplateMetaEntries(viewsResponse.data);
      const nextMetaEntries = existingMetaEntries.filter((meta) => meta.zuid !== entry.zuid);
      const metaCode = buildTemplateMetaCode(nextMetaEntries);

      if (existingMetaView?.ZUID) {
        await agent.views.updateView(currentInstance.zuid, existingMetaView.ZUID, metaCode);
      } else {
        await agent.views.createView(currentInstance.zuid, metaPath, metaCode, 'ajax-json');
      }

      await queryClient.invalidateQueries({
        queryKey: ['view-files', currentInstance.zuid],
        exact: false,
        refetchType: 'active'
      });

      if (selectedTemplateBasePath === entry.basePath) {
        setSelectedTemplateBasePath('');
      }
      appToast.success('Starter layout deleted');
    } catch (error) {
      appToast.error(
        'Failed to delete starter layout',
        error instanceof Error ? error.message : 'Please try again.'
      );
    } finally {
      setIsDeletingTemplate(false);
    }
  };

  const handleSaveTemplate = async () => {
    if (!currentInstance?.zuid || !currentModel?.zuid) return;

    const nextTemplateName = templateName.trim();
    if (!nextTemplateName) {
      appToast.error('Starter layout name is required', 'Enter a starter layout name before saving.');
      return;
    }

    const layoutTree = buildLayoutTreeFromCanvas(canvasElements, layoutsQuery.data);
    const jsonCode = JSON.stringify(layoutTree);
    const zhtmlCode = buildHtmlFromLayoutTree(layoutTree);

    setIsSavingTemplate(true);
    try {
      const viewsResponse = await agent.views.getViews(currentInstance.zuid);
      const viewMap = new Map(viewsResponse.data.map((view) => [view.fileName, view]));
      const metaPath = buildTemplateFilePath('', 'meta');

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

      const existingJsonView = viewMap.get(jsonPath);
      const existingZhtmlView = viewMap.get(zhtmlPath);
      const existingMetaView = viewMap.get(metaPath);

      const metaPayload: TemplateMeta = {
        zuid: templateZuid,
        name: nextTemplateName,
        thumbnail: '',
        availableToModels: resolveTemplateAvailableModels(currentModel.zuid, propertyContextScope)
      };
      const existingMetaEntries = getTemplateMetaEntries(viewsResponse.data);
      const metaCode = buildTemplateMetaCode([...existingMetaEntries, metaPayload]);

      if (existingJsonView?.ZUID) {
        await agent.views.updateView(currentInstance.zuid, existingJsonView.ZUID, jsonCode);
      } else {
        await agent.views.createView(currentInstance.zuid, jsonPath, jsonCode, 'ajax-json');
      }

      if (existingZhtmlView?.ZUID) {
        await agent.views.updateView(currentInstance.zuid, existingZhtmlView.ZUID, zhtmlCode);
      } else {
        await agent.views.createView(currentInstance.zuid, zhtmlPath, zhtmlCode, 'ajax-html');
      }

      if (existingMetaView?.ZUID) {
        await agent.views.updateView(currentInstance.zuid, existingMetaView.ZUID, metaCode);
      } else {
        await agent.views.createView(currentInstance.zuid, metaPath, metaCode, 'ajax-json');
      }

      await queryClient.invalidateQueries({
        queryKey: ['view-files', currentInstance.zuid],
        exact: false,
        refetchType: 'active'
      });

      setSelectedTemplateBasePath(basePath);
      setTemplateName('');
      appToast.success('Starter layout saved');
      setTemplateDialogOpen(false);
    } catch (error) {
      appToast.error(
        'Failed to save starter layout',
        error instanceof Error ? error.message : 'Please try again.'
      );
    } finally {
      setIsSavingTemplate(false);
    }
  };

  const needle = query.trim().toLowerCase();
  const filteredText = useMemo(
    () => TEXT_ELEMENTS.filter((element) => !needle || element.name.toLowerCase().includes(needle)),
    [needle]
  );
  const filteredMedia = useMemo(
    () =>
      MEDIA_ELEMENTS.filter((element) => !needle || element.name.toLowerCase().includes(needle)),
    [needle]
  );
  const filteredBlocks = useMemo(
    () => blocks.filter((element) => !needle || element.name.toLowerCase().includes(needle)),
    [blocks, needle]
  );
  const filteredTemplates = useMemo(() => {
    const value = templateSearch.trim().toLowerCase();
    if (!value) return templateEntries;
    return templateEntries.filter(
      (entry) =>
        entry.name.toLowerCase().includes(value) || entry.templateKey.toLowerCase().includes(value)
    );
  }, [templateEntries, templateSearch]);
  const selectedTemplateEntry = useMemo(
    () => templateEntries.find((entry) => entry.basePath === selectedTemplateBasePath),
    [templateEntries, selectedTemplateBasePath]
  );

  const canShowTemplateControls = Boolean(
    currentModel?.zuid && currentItem?.zuid && currentItem?.kind !== 'template'
  );
  const currentRoleName = currentUserRoleNameFromUsersRoles;
  const isAllowedStarterLayoutRole = useMemo(() => {
    if (ALLOWED_STARTER_LAYOUT_ROLE_NAMES.has(currentRoleName)) return true;
    if (currentRoleName === 'admin') {
      // Allow global Admin only. Scoped/granular Admin roles (e.g. Division Admin variants)
      // should not access Starter Layout Library.
      return !isGranularScopedRole;
    }
    return false;
  }, [currentRoleName, isGranularScopedRole]);
  const isRoleCheckReady = useMemo(
    () => usersRolesQuery.isSuccess || usersRolesQuery.isError,
    [usersRolesQuery.isError, usersRolesQuery.isSuccess]
  );
  const canAccessStarterLayoutLibrary =
    true ||
    (propertyContextScope === 'territory' &&
      isRoleCheckReady &&
      isAllowedStarterLayoutRole &&
      Boolean(currentUserRoleZuid));

  useEffect(() => {
    if (canAccessStarterLayoutLibrary) return;
    if (!templateSelectOpen) return;
    setTemplateSelectOpen(false);
  }, [canAccessStarterLayoutLibrary, templateSelectOpen]);

  return (
    <div className="flex flex-col gap-4">
      {canShowTemplateControls && (
        <>
          <div className="rounded-xl border border-border/70 bg-background/80 shadow-sm overflow-hidden">
            <button
              type="button"
              className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left"
              onClick={() => setTemplatesExpanded((prev) => !prev)}
            >
              <p className="text-xs uppercase tracking-[0.24em] text-muted-foreground">Starter Layouts</p>
              <ChevronDown
                className={cn(
                  'size-4 text-muted-foreground transition-transform',
                  templatesExpanded ? 'rotate-180' : 'rotate-0'
                )}
              />
            </button>
            {templatesExpanded && (
              <div className="border-t border-border/70 px-3 pb-3 pt-3 space-y-2">
                {canAccessStarterLayoutLibrary && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full h-10 justify-between font-semibold"
                    onClick={() => {
                      setTemplateSearch('');
                      setTemplateSelectOpen(true);
                    }}
                    disabled={templateEntries.length === 0}
                  >
                    <span className="min-w-0 truncate">Select Starter Layout</span>
                    <ExternalLink
                      className="size-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </Button>
                )}
                {templateEntries.length === 0 && (
                  <p className="text-xs text-muted-foreground">
                    No starter layouts available for this item.
                  </p>
                )}
              </div>
            )}
          </div>
          <Dialog
            open={templateDialogOpen}
            onOpenChange={setTemplateDialogOpen}
          >
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>New starter layout</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div className="grid grid-cols-[1fr_auto] gap-2">
                  <Input
                    value={templateName}
                    onChange={(event) => setTemplateName(event.target.value)}
                    placeholder="Starter layout name"
                    className="h-9"
                  />
                  <Button
                    size="sm"
                    onClick={handleSaveTemplate}
                    disabled={isSavingTemplate || !templateName.trim()}
                  >
                    {isSavingTemplate ? 'Saving...' : 'Save as starter layout'}
                  </Button>
                </div>
                {isResolvingTerritory && (
                  <p className="text-xs text-muted-foreground">Resolving starter layout context...</p>
                )}
              </div>
            </DialogContent>
          </Dialog>

          <Dialog
            open={templateSelectOpen}
            onOpenChange={(nextOpen) => {
              setTemplateSelectOpen(nextOpen);
              if (!nextOpen) {
                setTemplateSearch('');
                setSelectedTemplateBasePath('');
              }
            }}
          >
            <DialogContent className="max-w-3xl max-h-[85vh] overflow-hidden p-0">
              <div className="flex max-h-[85vh] flex-col">
                <div className="border-b border-border/70 px-5 pb-4 pt-5 pr-10">
                  <DialogHeader className="gap-1">
                    <DialogTitle>Select starter layout</DialogTitle>
                  </DialogHeader>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>
                      {selectedTemplateEntry ? 1 : 0} selected · {filteredTemplates.length} shown /{' '}
                      {templateEntries.length}
                    </span>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={!selectedTemplateBasePath || !applyTemplate || isApplying}
                        onClick={() => {
                          applyTemplate?.(selectedTemplateBasePath);
                          setSelectedTemplateBasePath('');
                          setTemplateSelectOpen(false);
                        }}
                      >
                        {isApplying ? 'Applying starter layout...' : 'Apply starter layout'}
                      </Button>
                    </div>
                  </div>
                  <div className="mt-3">
                    <Input
                      value={templateSearch}
                      onChange={(event) => setTemplateSearch(event.target.value)}
                      placeholder="Filter starter layouts..."
                      disabled={templateEntries.length === 0}
                    />
                  </div>
                </div>
                <div className="flex-1 overflow-auto px-5 py-4">
                  <div className="space-y-3">
                    {templateEntries.length === 0 && (
                      <p className="text-xs text-muted-foreground">No starter layouts available.</p>
                    )}
                    {templateEntries.length > 0 && (
                      <div className="overflow-hidden rounded-md border border-border/70 bg-background">
                        <div className="divide-y divide-border/70">
                          <button
                            type="button"
                            className="flex w-full items-start gap-3 rounded-md border border-dashed border-border/70 bg-muted/30 px-4 py-3 text-left text-sm transition-colors hover:border-primary/40 hover:bg-primary/10"
                            onClick={() => {
                              setSelectedTemplateBasePath('');
                              setTemplateSelectOpen(false);
                            }}
                          >
                            <span className="mt-1 inline-flex size-6 items-center justify-center rounded-full border border-border/70 bg-background text-xs font-semibold text-muted-foreground">
                              -
                            </span>
                            <span className="min-w-0">
                              <span className="block font-medium text-foreground">
                                No selection
                              </span>
                              <span className="mt-1 block text-xs text-muted-foreground">
                                Clear the current starter layout selection.
                              </span>
                            </span>
                          </button>
                          {filteredTemplates.map((entry) => {
                            const isSelected = entry.basePath === selectedTemplateBasePath;
                            return (
                              <button
                                key={entry.basePath}
                                type="button"
                                className={cn(
                                  'flex w-full items-start gap-3 border border-transparent px-4 py-3 text-sm text-left transition-colors hover:border-primary/40 hover:bg-primary/10 cursor-pointer',
                                  isSelected && 'border-primary/45 bg-primary/10'
                                )}
                                onClick={() => {
                                  setSelectedTemplateBasePath(entry.basePath);
                                }}
                              >
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  readOnly
                                  className="mt-1 size-4 rounded border-border/70 text-primary"
                                  aria-label={isSelected ? 'Selected' : 'Not selected'}
                                />
                                <img
                                  src={entry.meta?.thumbnail || '/images/images-placeholder.jpg'}
                                  alt={entry.name}
                                  className="size-10 shrink-0 rounded-md object-cover aspect-square"
                                  loading="lazy"
                                />
                                <div className="min-w-0">
                                  <p className="break-words whitespace-normal leading-snug">
                                    {entry.name}
                                  </p>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </DialogContent>
          </Dialog>

          <Dialog
            open={manageDialogOpen}
            onOpenChange={setManageDialogOpen}
          >
            <DialogContent className="sm:max-w-3xl">
              <DialogHeader>
                <DialogTitle>Manage starter layouts</DialogTitle>
                <DialogDescription>Edit, rename, or delete existing starter layouts.</DialogDescription>
              </DialogHeader>
              <div className="max-h-[60vh] overflow-y-auto space-y-3 pr-1">
                {templateEntries.length === 0 && (
                  <p className="text-sm text-muted-foreground">No starter layouts found.</p>
                )}
                {templateEntries.map((entry) => (
                  <div
                    key={entry.basePath}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/70 bg-background/70 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-foreground">{entry.name}</div>
                      <div className="text-xs text-muted-foreground">zuid: {entry.templateKey}</div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => beginRenameTemplate(entry)}
                      >
                        Rename
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-red-600 hover:text-red-700"
                        disabled={isDeletingTemplate}
                        onClick={() => handleDeleteTemplate(entry)}
                      >
                        Delete
                      </Button>
                    </div>
                    {editingTemplateBasePath === entry.basePath && (
                      <div className="w-full grid grid-cols-[1fr_auto] gap-2">
                        <Input
                          value={editingTemplateName}
                          onChange={(event) => setEditingTemplateName(event.target.value)}
                          placeholder="Starter layout name"
                          className="h-9"
                        />
                        <Button
                          size="sm"
                          onClick={handleRenameTemplate}
                          disabled={isUpdatingTemplate || !editingTemplateName.trim()}
                        >
                          {isUpdatingTemplate ? 'Saving...' : 'Save'}
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setManageDialogOpen(false)}
                >
                  Close
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </>
      )}

      <div>
        <Input
          placeholder="Filter elements, blocks, layouts..."
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="h-10 rounded-xl border-border/70 bg-background/70 shadow-sm"
        />
      </div>

      <Tabs
        defaultValue="elements"
        value={activeTab}
        onValueChange={setActiveTab}
        className="flex flex-col gap-4"
      >
        <TabsList className="bg-background/90 w-full shrink-0 border border-border/70 shadow-sm rounded-xl grid grid-cols-2">
          <TabsTrigger value="elements">Elements</TabsTrigger>
          <TabsTrigger value="blocks">Blocks</TabsTrigger>
        </TabsList>
        <TabsContent
          value="elements"
          className="flex-1"
        >
          <div className="pb-12">
            {needle && (
              <p className="text-xs text-muted-foreground mb-3">Showing results for "{query}"</p>
            )}
            <p className="text-xs uppercase tracking-[0.24em] text-muted-foreground mb-2">Text</p>
            <div className="grid grid-cols-2 gap-3">
              {filteredText.map((element) => (
                <div
                  key={element.id}
                  className="relative flex-1"
                >
                  {activeElement?.id === element.id && (
                    <div
                      className="
   absolute inset-0
   rounded-lg border-2 border-dashed border-border/70
   bg-muted/40 flex items-center justify-center
   pointer-events-none
   "
                    ></div>
                  )}
                  <DraggableElement element={element} />
                </div>
              ))}
              {filteredText.length === 0 && (
                <p className="col-span-2 text-xs text-muted-foreground italic">
                  No matching text elements.
                </p>
              )}
            </div>
            <Separator className="my-6 bg-border/70" />
            <p className="text-xs uppercase tracking-[0.24em] text-muted-foreground mb-2">Media</p>
            <div className="grid grid-cols-2 gap-3">
              {filteredMedia.map((element) => (
                <div
                  key={element.id}
                  className="relative flex-1"
                >
                  {activeElement?.id === element.id && (
                    <div
                      className="
   absolute inset-0
   rounded-lg border-2 border-dashed border-border/70
   bg-muted/40 flex items-center justify-center
   pointer-events-none
   "
                    ></div>
                  )}
                  <DraggableElement element={element} />
                </div>
              ))}
              {filteredMedia.length === 0 && (
                <p className="col-span-2 text-xs text-muted-foreground italic">
                  No matching media elements.
                </p>
              )}
            </div>
            <Separator className="my-6 bg-border/70" />
            <LayoutColumnsAndDesigns />
          </div>
        </TabsContent>
        <TabsContent value="blocks">
          <div className="pb-12">
            {needle && (
              <p className="text-xs text-muted-foreground mb-3">Showing results for "{query}"</p>
            )}
            <p className="text-xs uppercase tracking-[0.24em] text-muted-foreground mb-2">Blocks</p>
            {blocksQuery.isLoading && (
              <p className="text-sm text-muted-foreground">Loading blocks…</p>
            )}
            {blocksQuery.isError && <p className="text-sm text-red-500">Failed to load blocks.</p>}
            {!blocksQuery.isLoading && filteredBlocks.length === 0 && (
              <p className="text-sm text-muted-foreground">
                {needle ? 'No matching blocks.' : 'No blocks found.'}
              </p>
            )}
            <div className="grid grid-cols-2 gap-3">
              {filteredBlocks.map((element) => (
                <div
                  key={element.id}
                  className="relative"
                >
                  {activeElement?.id === element.id && (
                    <div
                      className="
   absolute inset-0
   rounded-lg border-2 border-dashed border-border/70
   bg-muted/40 flex items-center justify-center
   pointer-events-none
   "
                    ></div>
                  )}
                  <DraggableElement
                    element={element}
                    className="h-[210px]"
                  />
                </div>
              ))}
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
