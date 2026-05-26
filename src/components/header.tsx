import { useNavigate } from '@tanstack/react-router';
import {
  CheckCircle2,
  CircleHelp,
  Loader2,
  LogOut,
  MapPin,
  Menu,
  Moon,
  PanelLeft,
  Pencil,
  Redo,
  Save,
  Send,
  Sun,
  Undo
} from 'lucide-react';
import { useMemo, useState } from 'react';

import { useCurrentInstance } from '@/hooks/api/accounts/use-current-instance';
import { useGetUser } from '@/hooks/api/auth/use-get-user';
import { useCurrentItem } from '@/hooks/api/items/use-current-item';
import { useGetItems } from '@/hooks/api/items/use-get-items';
import { useCurrentModel } from '@/hooks/api/models/use-current-model';
import { usePublishViews } from '@/hooks/api/views/use-publish-views';
import { useSaveViews } from '@/hooks/api/views/use-save-views';
import { useViewVersions } from '@/hooks/api/views/use-view-versions';
import { useCanvasElements } from '@/hooks/drag-and-drop/use-canvas-elements';
import { useTheme } from '@/hooks/use-theme';
import { useToggleSideMenu } from '@/hooks/use-toggle-side-menu';
import { parseBlockParsley } from '@/lib/block-variants';
import { clearAuthCookies } from '@/lib/utils';

import { CanvasHeadtagsDialog } from './canvas/canvas-headtags-dialog';
import PreviewButtons from './preview-buttons';
import ScreenToggle from './screen-toggle';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';
import VersionSelect from './version-select';

const SELECTED_PROPERTY_STORAGE_KEY = 'tsa:lastItemListSearch';
const PROPERTY_MODEL_ZUIDS = {
  territory: '6-deab97cfd9-wb5km4',
  division: '6-acb19a94bd-4q8ftj',
  location: '6-b4c9aba69c-h2nqvm'
} as const;

type PropertyScope = 'location' | 'division' | 'territory';

const parseSelectedProperty = () => {
  if (typeof window === 'undefined') return null;
  const stored = window.sessionStorage.getItem(SELECTED_PROPERTY_STORAGE_KEY);
  if (!stored) return null;
  const params = new URLSearchParams(stored.startsWith('?') ? stored.slice(1) : stored);
  const scopeParam = params.get('scope');
  const locationParam = params.get('location');
  if (!locationParam) return null;
  const scope: PropertyScope =
    scopeParam === 'division' || scopeParam === 'territory' ? scopeParam : 'location';
  const modelZuid = PROPERTY_MODEL_ZUIDS[scope];
  return {
    scope,
    modelZuid,
    itemZuid: locationParam
  };
};

const getScopeForModelZuid = (modelZuid?: string | null) => {
  if (!modelZuid) return null;
  const entry = Object.entries(PROPERTY_MODEL_ZUIDS).find(([, value]) => value === modelZuid);
  return (entry?.[0] as PropertyScope | undefined) ?? null;
};
const getUnavailablePropertyLabel = (scope?: PropertyScope | null) => {
  if (!scope) return 'Unavailable property';
  return `Unavailable ${scope}`;
};

const resolveItemLabel = (item?: {
  data?: unknown;
  web?: { metaTitle?: string | null };
  meta?: { ZUID?: string | null };
}) => {
  if (!item) return 'Untitled item';
  const data = item.data as Record<string, unknown> | undefined;
  const fallback =
    data?.name ??
    data?.title ??
    data?.label ??
    data?.meta_title ??
    data?.metaTitle ??
    item.web?.metaTitle ??
    item.meta?.ZUID;
  return String(fallback ?? 'Untitled item');
};
const resolveCurrentItemLabel = (item?: { name?: string | null; zuid?: string | null }) =>
  String(item?.name ?? item?.zuid ?? 'Untitled item');

export default function Header() {
  const navigate = useNavigate();
  const { isOpen, onOpen, onClose } = useToggleSideMenu();
  const { undo, redo, canUndo, canRedo, isDirty } = useCanvasElements();
  const canvasElements = useCanvasElements((state) => state.canvasElements);
  const { currentItem } = useCurrentItem();
  const { currentInstance } = useCurrentInstance();
  const { currentModel } = useCurrentModel();
  const { currentVersion, publishVersion, isPublished } = useViewVersions();
  const { save, isPending, canSave, isTemplate } = useSaveViews();
  const { publish, isPending: isPublishing } = usePublishViews();
  const userQuery = useGetUser();
  const [isPublishDialogOpen, setPublishDialogOpen] = useState(false);
  const [isHelpDialogOpen, setHelpDialogOpen] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const { isDark, toggleTheme } = useTheme();
  const userData = userQuery.data?.data;
  const firstName = userData?.firstName ?? 'Guest';
  const lastName = userData?.lastName ?? '';
  const userEmail = userData?.email ?? '';
  const userInitial = firstName ? firstName[0]?.toUpperCase() : 'G';
  const displayName = `${firstName} ${lastName}`.trim() || 'Guest';
  const selectedProperty = useMemo(() => {
    if (currentItem?.kind === 'template') return null;
    const stored = parseSelectedProperty();
    if (stored) return stored;
    if (currentModel?.zuid && currentItem?.zuid) {
      const scope = getScopeForModelZuid(currentModel.zuid);
      if (scope) {
        return {
          scope,
          modelZuid: currentModel.zuid,
          itemZuid: currentItem.zuid
        };
      }
    }
    return null;
  }, [currentItem?.kind, currentItem?.zuid, currentModel?.zuid]);
  const shouldLoadSelectedProperty = Boolean(
    selectedProperty?.modelZuid && selectedProperty?.itemZuid
  );
  const selectedPropertyQuery = useGetItems(
    currentInstance?.zuid,
    shouldLoadSelectedProperty ? selectedProperty?.modelZuid : undefined,
    undefined,
    1000
  );
  const selectedPropertyLabel = useMemo(() => {
    if (!selectedProperty?.itemZuid) return '';
    const items = selectedPropertyQuery.data?.data ?? [];
    const match = items.find((item) => item.meta?.ZUID === selectedProperty.itemZuid);
    if (match) return resolveItemLabel(match);
    if (currentItem?.zuid === selectedProperty.itemZuid) {
      return resolveCurrentItemLabel(currentItem);
    }
    if (selectedPropertyQuery.isLoading || selectedPropertyQuery.isFetching) return '';
    return getUnavailablePropertyLabel(selectedProperty?.scope);
  }, [
    currentItem,
    selectedProperty?.itemZuid,
    selectedProperty?.scope,
    selectedPropertyQuery.data,
    selectedPropertyQuery.isFetching,
    selectedPropertyQuery.isLoading
  ]);
  const hasMissingBlockVariants = useMemo(() => {
    return canvasElements.some((element) => {
      if (element.type !== 'block') return false;
      if (element.obj.blockVariantZuid) return false;
      const contentVariant = parseBlockParsley(element.obj.content ?? '').variantZuid;
      if (contentVariant) return false;
      const htmlVariant = parseBlockParsley(element.obj.htmlString ?? '').variantZuid;
      return !htmlVariant;
    });
  }, [canvasElements]);

  const isCurrentPublished =
    Boolean(currentVersion) && Boolean(publishVersion) && currentVersion === publishVersion;
  const showPublished = !isTemplate && !isDirty && (isCurrentPublished || isPublished === true);
  const publishLabel = isDirty ? 'Save & Publish' : 'Publish';

  const handleLogout = () => {
    clearAuthCookies();
    navigate({ to: '/login', replace: true });
  };

  const handlePublishClick = async () => {
    setPublishError(null);
    try {
      if (isDirty || !currentVersion) {
        await save();
      }
      setPublishDialogOpen(true);
    } catch (error) {
      setPublishError(
        error instanceof Error ? error.message : 'Save failed. Try again before publishing.'
      );
    }
  };

  const handlePublishConfirm = async () => {
    setPublishError(null);
    try {
      await publish();
      setPublishDialogOpen(false);
    } catch (error) {
      setPublishError(
        error instanceof Error ? error.message : 'Publish failed. Check your permissions.'
      );
    }
  };

  return (
    <header
      className={`fixed top-0 inset-x-0 z-50 border-b backdrop-blur-xl ${
        isTemplate
          ? 'border-amber-300/70 bg-amber-50/90 dark:border-amber-400/40 dark:bg-amber-500/10'
          : 'border-border/70 bg-background/90'
      }`}
    >
      <div className="mx-auto w-full max-w-[1600px] px-4 py-3">
        <div className="flex items-center justify-between gap-3 sm:hidden">
          <div className="flex items-center rounded-full border border-border/70 bg-background/80 p-1 shadow-sm">
            <Button
              onClick={isOpen ? onClose : onOpen}
              variant="ghost"
              size="icon"
              aria-label="Toggle side navigation"
            >
              <Menu />
            </Button>
          </div>
          <Popover>
            <PopoverTrigger asChild>
              <Button
                size="default"
                variant="ghost"
                className="shadow-sm"
                aria-label="Profile menu"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground shadow-sm">
                  {userInitial}
                </span>
              </Button>
            </PopoverTrigger>
            <PopoverContent
              align="end"
              className="w-64 p-0"
            >
              <div className="p-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary text-sm font-semibold text-primary-foreground shadow-sm">
                    {userInitial}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">{displayName}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {userEmail || 'Signed in'}
                    </p>
                  </div>
                </div>
              </div>
              <div className="border-t border-border/70 p-1">
                <Button
                  variant="ghost"
                  className="w-full justify-start gap-2"
                  onClick={() => setHelpDialogOpen(true)}
                >
                  <CircleHelp className="size-4" />
                  Help
                </Button>
                <Button
                  variant="ghost"
                  className="w-full justify-start gap-2"
                  onClick={toggleTheme}
                  aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                >
                  {isDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
                  {isDark ? 'Light mode' : 'Dark mode'}
                </Button>
                <Button
                  variant="ghost"
                  className="w-full justify-start gap-2"
                  onClick={handleLogout}
                >
                  <LogOut className="size-4" />
                  Log out
                </Button>
              </div>
            </PopoverContent>
          </Popover>
        </div>
        {selectedProperty && (
          <div className="mt-2 flex items-center justify-between gap-2 rounded-full border border-border/70 bg-background/80 px-3 py-1 text-xs sm:hidden">
            <div className="flex min-w-0 items-center gap-2 text-muted-foreground">
              <MapPin className="size-3 text-muted-foreground" />
              {selectedPropertyQuery.isLoading ? (
                <span className="flex items-center gap-2 text-muted-foreground">
                  <Loader2 className="size-3 animate-spin" />
                  Loading property...
                </span>
              ) : (
                <span className="min-w-0 truncate font-semibold text-foreground">
                  {selectedPropertyLabel}
                </span>
              )}
            </div>
            <span className="shrink-0 rounded-full border border-border/60 bg-muted/40 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
              {selectedProperty.scope}
            </span>
          </div>
        )}

        <div className="mt-3 -mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1 sm:hidden">
          {isTemplate && (
            <div className="flex items-center gap-2 rounded-full border border-border/70 bg-background/80 px-3 py-1 text-xs shadow-sm shrink-0">
              <Pencil className="size-3 text-muted-foreground" />
              <span className="font-semibold text-foreground whitespace-nowrap">
                Template Editing Mode
              </span>
            </div>
          )}
          <div className="flex items-center gap-1 rounded-full bg-background/80 px-1.5 py-1 shadow-sm shrink-0">
            <PreviewButtons />
            <VersionSelect />
            {!isTemplate && <CanvasHeadtagsDialog />}
          </div>
          <div className="flex items-center gap-1 rounded-full border border-border/70 bg-background/80 px-1.5 py-1 shadow-sm shrink-0">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={undo}
              disabled={!canUndo}
            >
              <Undo />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={redo}
              disabled={!canRedo}
            >
              <Redo />
            </Button>
          </div>
          {isTemplate && (
            <div className="flex items-center gap-2 rounded-full border border-border/70 bg-background/80 px-3 py-1 text-xs shadow-sm shrink-0">
              <Pencil className="size-3 text-muted-foreground" />
              <span className="font-semibold text-foreground whitespace-nowrap">
                Template Editing Mode
              </span>
            </div>
          )}
          <div className="flex items-center gap-2 rounded-full border border-border/70 bg-background/80 px-1.5 py-1 shadow-sm shrink-0">
            <Button
              size="default"
              variant={isTemplate ? 'default' : 'secondary'}
              className={isTemplate ? 'shadow-sm' : 'shadow-none'}
              disabled={!canSave || isPending || hasMissingBlockVariants}
              onClick={() => {
                save().catch(() => undefined);
              }}
            >
              <p className="hidden lg:inline">
                {isPending ? 'Saving...' : isTemplate ? 'Save Starter Layout' : 'Save'}
              </p>
              <Save className="lg:hidden" />
            </Button>
            {showPublished ? (
              <div className="flex items-center gap-1.5 rounded-full border border-emerald-200/70 bg-emerald-50 px-3 py-2 text-emerald-700 text-sm font-semibold dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-200">
                <CheckCircle2 className="size-4" />
                <span className="hidden lg:inline">Published</span>
              </div>
            ) : !isTemplate ? (
              <Button
                size="default"
                className="shadow-sm"
                disabled={!canSave || isPending || isPublishing || hasMissingBlockVariants}
                onClick={handlePublishClick}
              >
                <p className="hidden lg:inline">{isPublishing ? 'Publishing...' : publishLabel}</p>
                <Send className="lg:hidden" />
              </Button>
            ) : null}
          </div>
        </div>

        <div className="hidden sm:flex w-full items-center gap-4">
          <div className="flex items-center gap-3 shrink-0">
            <div className="flex items-center rounded-full border border-border/70 bg-background/80 p-1 shadow-sm">
              <Button
                onClick={isOpen ? onClose : onOpen}
                variant="ghost"
                size="icon"
                aria-label="Toggle side navigation"
              >
                <PanelLeft />
              </Button>
            </div>
            {selectedProperty && (
              <div className="flex items-center gap-2 rounded-full border border-border/70 bg-background/80 px-3 py-1 text-xs">
                <MapPin className="size-3 text-muted-foreground" />
                {selectedPropertyQuery.isLoading ? (
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <Loader2 className="size-3 animate-spin" />
                    Loading property...
                  </span>
                ) : (
                  <span className="max-w-[220px] truncate font-semibold text-foreground">
                    {selectedPropertyLabel}
                  </span>
                )}
                <span className="shrink-0 rounded-full border border-border/60 bg-muted/40 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {selectedProperty.scope}
                </span>
              </div>
            )}
          </div>
          {isTemplate && (
            <div className="flex items-center gap-2 rounded-full border border-border/70 bg-background/80 px-3 py-1 text-xs shadow-sm shrink-0">
              <Pencil className="size-3 text-muted-foreground" />
              <span className="font-semibold text-foreground whitespace-nowrap">
                Template Editing Mode
              </span>
            </div>
          )}

          <div className="flex w-full flex-1 flex-wrap items-center justify-center gap-2 min-w-0">
            <ScreenToggle />
            <div className="hidden md:flex items-center gap-1 rounded-full bg-background/80 px-1.5 py-1 shadow-sm">
              <PreviewButtons />
              <VersionSelect />
              {!isTemplate && <CanvasHeadtagsDialog />}
            </div>
            <div className="flex md:hidden items-center gap-1">
              <PreviewButtons />
              <VersionSelect />
              {!isTemplate && <CanvasHeadtagsDialog />}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:flex items-center rounded-full border border-border/70 bg-background/80 px-1.5 py-1 shadow-sm">
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={undo}
                disabled={!canUndo}
              >
                <Undo />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={redo}
                disabled={!canRedo}
              >
                <Redo />
              </Button>
            </div>
            <div className="flex items-center gap-2 rounded-full border border-border/70 bg-background/80 px-1.5 py-1 shadow-sm">
              <Button
                size="default"
                variant={isTemplate ? 'default' : 'secondary'}
                className={isTemplate ? 'shadow-sm' : 'shadow-none'}
                disabled={!canSave || isPending || hasMissingBlockVariants}
                onClick={() => {
                  save().catch(() => undefined);
                }}
              >
                <p className="hidden lg:inline">
                  {isPending ? 'Saving...' : isTemplate ? 'Save Starter Layout' : 'Save'}
                </p>
                <Save className="lg:hidden" />
              </Button>
              {showPublished ? (
                <div className="flex items-center gap-1.5 rounded-full border border-emerald-200/70 bg-emerald-50 px-3 py-2 text-emerald-700 text-sm font-semibold dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-200">
                  <CheckCircle2 className="size-4" />
                  <span className="hidden lg:inline">Published</span>
                </div>
              ) : !isTemplate ? (
                <Button
                  size="default"
                  className="shadow-sm"
                  disabled={!canSave || isPending || isPublishing || hasMissingBlockVariants}
                  onClick={handlePublishClick}
                >
                  <p className="hidden lg:inline">
                    {isPublishing ? 'Publishing...' : publishLabel}
                  </p>
                  <Send className="lg:hidden" />
                </Button>
              ) : null}
            </div>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  size="default"
                  variant="ghost"
                  className="shadow-sm"
                  aria-label="Profile menu"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground shadow-sm">
                    {userInitial}
                  </span>
                  <span className="hidden lg:inline">Profile</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent
                align="end"
                className="w-64 p-0"
              >
                <div className="p-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary text-sm font-semibold text-primary-foreground shadow-sm">
                      {userInitial}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground">
                        {displayName}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {userEmail || 'Signed in'}
                      </p>
                    </div>
                  </div>
                </div>
                <div className="border-t border-border/70 p-1">
                  <Button
                    variant="ghost"
                    className="w-full justify-start gap-2"
                    onClick={() => setHelpDialogOpen(true)}
                  >
                    <CircleHelp className="size-4" />
                    Help
                  </Button>
                  <Button
                    variant="ghost"
                    className="w-full justify-start gap-2"
                    onClick={toggleTheme}
                    aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                  >
                    {isDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
                    {isDark ? 'Light mode' : 'Dark mode'}
                  </Button>
                  <Button
                    variant="ghost"
                    className="w-full justify-start gap-2"
                    onClick={handleLogout}
                  >
                    <LogOut className="size-4" />
                    Log out
                  </Button>
                </div>
              </PopoverContent>
            </Popover>
          </div>
        </div>
      </div>

      <Dialog
        open={isHelpDialogOpen}
        onOpenChange={setHelpDialogOpen}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Help</DialogTitle>
            <DialogDescription>
              Quick guidance for working faster in the page editor.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-5 text-sm">
            <div className="space-y-2">
              <p className="font-semibold text-foreground">Keyboard shortcuts</p>
              <div className="grid gap-2 sm:grid-cols-[auto_1fr] sm:items-center">
                <div className="font-mono text-xs text-muted-foreground">Cmd/Ctrl + S</div>
                <p className="text-muted-foreground">Save the current layout.</p>
                <div className="font-mono text-xs text-muted-foreground">Cmd/Ctrl + Z</div>
                <p className="text-muted-foreground">Undo the last canvas change.</p>
                <div className="font-mono text-xs text-muted-foreground">Cmd/Ctrl + Shift + Z</div>
                <p className="text-muted-foreground">Redo the last undone change.</p>
                <div className="font-mono text-xs text-muted-foreground">Ctrl + Y</div>
                <p className="text-muted-foreground">Redo on Windows.</p>
                <div className="font-mono text-xs text-muted-foreground">Cmd/Ctrl + C</div>
                <p className="text-muted-foreground">Copy the selected element.</p>
                <div className="font-mono text-xs text-muted-foreground">Cmd/Ctrl + X</div>
                <p className="text-muted-foreground">Cut the selected element.</p>
                <div className="font-mono text-xs text-muted-foreground">Cmd/Ctrl + V</div>
                <p className="text-muted-foreground">Paste after the selected element.</p>
              </div>
            </div>
            <div className="space-y-2">
              <p className="font-semibold text-foreground">Canvas tips</p>
              <p className="text-muted-foreground">
                Select an element first before copying or pasting. Layout and column elements paste
                with their nested children intact.
              </p>
              <p className="text-muted-foreground">
                Use the viewport controls in the header to preview desktop, tablet, and mobile
                layouts without leaving the editor.
              </p>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {!isTemplate && (
        <Dialog
          open={isPublishDialogOpen}
          onOpenChange={(nextOpen) => {
            if (!nextOpen) setPublishError(null);
            setPublishDialogOpen(nextOpen);
          }}
        >
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Publish Layout</DialogTitle>
              <DialogDescription>
                This will immediately make{' '}
                <span className="font-semibold">v{currentVersion ?? 'latest'}</span> of{' '}
                {currentItem?.name ?? 'this page'} available on all of your platforms.
              </DialogDescription>
            </DialogHeader>
            {publishError && <p className="text-sm text-red-600">{publishError}</p>}
            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                variant="ghost"
                onClick={() => setPublishDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                variant="default"
                onClick={handlePublishConfirm}
                disabled={isPublishing}
              >
                {isPublishing ? 'Publishing...' : 'Publish Layout'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </header>
  );
}
