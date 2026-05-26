import { useNavigate, useRouterState } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';

import { useGetUser } from '@/hooks/api/auth/use-get-user';
import { useCurrentItem } from '@/hooks/api/items/use-current-item';
import { useLibrarySearch } from '@/hooks/use-library-search';
import { useToggleSideMenu } from '@/hooks/use-toggle-side-menu';
import { cn } from '@/lib/utils';

import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Separator } from '../ui/separator';
import LayoutObjects from './layout-objects';

const SELECTED_PROPERTY_STORAGE_KEY = 'tsa:lastItemListSearch';
const PROPERTY_MODEL_ZUIDS = {
  territory: '6-deab97cfd9-wb5km4',
  division: '6-acb19a94bd-4q8ftj',
  location: '6-b4c9aba69c-h2nqvm'
} as const;

const getStoredSelectionTarget = () => {
  if (typeof window === 'undefined') return '';
  const stored = window.sessionStorage.getItem(SELECTED_PROPERTY_STORAGE_KEY);
  return stored ? (stored.startsWith('?') ? stored : `?${stored}`) : '';
};

const toSearchParams = (search: unknown) => {
  if (typeof search === 'string') {
    return new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  }
  if (!search || typeof search !== 'object') {
    return new URLSearchParams();
  }

  const entries: [string, string][] = Object.entries(search).flatMap(([key, value]) => {
    if (value === undefined || value === null) return [];
    if (Array.isArray(value)) {
      return value.map((entry) => [key, String(entry)] as [string, string]);
    }
    return [[key, String(value)] as [string, string]];
  });

  return new URLSearchParams(entries);
};

const getScopeForModelZuid = (modelZuid?: string | null) => {
  if (!modelZuid) return null;
  const entry = Object.entries(PROPERTY_MODEL_ZUIDS).find(([, value]) => value === modelZuid);
  return (entry?.[0] as keyof typeof PROPERTY_MODEL_ZUIDS | undefined) ?? null;
};

const normalizeSelectionTarget = (
  search: unknown,
  fallback?: {
    location?: string | null;
    scope?: keyof typeof PROPERTY_MODEL_ZUIDS | null;
  }
) => {
  const params = toSearchParams(search);
  const location = params.get('location') || fallback?.location;
  if (!location) return '';

  const next = new URLSearchParams();
  next.set('step', params.get('step') || (params.get('model') ? 'item' : 'model'));
  next.set('location', location);

  const model = params.get('model');
  const scope = params.get('scope') || fallback?.scope;
  const query = params.get('q');

  if (model) next.set('model', model);
  if (scope) next.set('scope', scope);
  if (query) next.set('q', query);
  if (params.get('selection') === 'locked') next.set('selection', 'locked');

  return `?${next.toString()}`;
};

const getPathSelectionParams = (pathname: unknown) => {
  if (typeof pathname !== 'string') return new URLSearchParams();
  const lastSegment = pathname.split('/').pop() ?? '';
  const ampIndex = lastSegment.indexOf('&');
  const queryIndex = lastSegment.indexOf('?');
  const splitIndex =
    ampIndex === -1
      ? queryIndex
      : queryIndex === -1
        ? ampIndex
        : Math.min(ampIndex, queryIndex);

  if (splitIndex === -1) return new URLSearchParams();
  return new URLSearchParams(lastSegment.slice(splitIndex + 1));
};

const getPathSelectionFallback = (pathname: unknown) => {
  if (typeof pathname !== 'string') return null;
  const segments = pathname.split('/').filter(Boolean);
  if (segments.length < 3) return null;

  const modelZuid = segments[1] ?? '';
  const itemSegment = segments[2] ?? '';
  const itemZuid = itemSegment.split('&')[0]?.split('?')[0] ?? '';
  const scope = getScopeForModelZuid(modelZuid);
  if (!scope || !itemZuid) return null;

  return {
    location: itemZuid,
    scope
  };
};

export default function SideNavigation() {
  const { isOpen } = useToggleSideMenu();
  const navigate = useNavigate();
  const currentSearch = useRouterState({
    select: (state) => state.location.search
  });
  const currentPathname = useRouterState({
    select: (state) => state.location.pathname
  });

  const userQuery = useGetUser();
  const firstName: string = userQuery.data?.data?.firstName ?? 'Guest';
  const userInitial = firstName ? firstName[0]?.toUpperCase() : 'G';
  const { query, setQuery } = useLibrarySearch();
  const { currentItem } = useCurrentItem();
  const storedSelectionTarget = getStoredSelectionTarget();
  const pathSelectionFallback = getPathSelectionFallback(currentPathname);
  const currentSelectionTarget = normalizeSelectionTarget(
    currentSearch,
    pathSelectionFallback ?? undefined
  );
  const pathSelectionParams = getPathSelectionParams(currentPathname);
  const pathSelectionTarget = normalizeSelectionTarget(
    `?${pathSelectionParams.toString()}`,
    pathSelectionFallback ?? undefined
  );
  const isPathSelectionLocked = pathSelectionParams.get('selection') === 'locked';
  const backTarget = currentSelectionTarget || pathSelectionTarget || storedSelectionTarget;
  const isSelectionLocked =
    toSearchParams(currentSearch).get('selection') === 'locked' ||
    isPathSelectionLocked ||
    toSearchParams(storedSelectionTarget).get('selection') === 'locked' ||
    toSearchParams(backTarget).get('selection') === 'locked';
  const shouldHideBackButton = (!backTarget && isPathSelectionLocked) || isSelectionLocked;

  const handleBackToItems = () => {
    if (currentItem?.kind === 'template') {
      navigate({ to: '/pvl/templates' });
      return;
    }
    if (typeof window === 'undefined') return;
    const target = backTarget ? `/${backTarget}` : '/?step=location';
    navigate({ to: target });
  };

  return (
    <aside
      className={cn(
        'bg-background/90 text-foreground rounded-2xl fixed w-[calc(100%-2rem)] sm:w-[var(--editor-bank-width)] bottom-[var(--editor-panel-gap)] top-36 sm:top-16 p-4 border border-border/70 shadow-[0_22px_60px_rgba(15,23,42,0.18)] backdrop-blur-xl transition-all duration-300 ease-in-out z-40',
        isOpen ? 'left-[var(--editor-panel-gap)]' : '-left-full'
      )}
    >
      <div className="flex h-full flex-col gap-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-900 text-sm font-semibold text-white dark:bg-slate-100 dark:text-slate-900">
              {userInitial}
            </div>
            <div className="leading-tight">
              <p className="text-xs uppercase tracking-[0.28em] text-muted-foreground">Library</p>
              <p className="text-lg font-semibold text-foreground">Build Elements</p>
            </div>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          <span className="font-semibold text-foreground">Item:</span>{' '}
          {currentItem?.name ?? 'No item selected'}
        </p>
        <div>
          <Input
            placeholder="Filter elements, blocks, layouts..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="h-10 rounded-xl border-border/70 bg-background/70 shadow-sm"
          />
        </div>

        {shouldHideBackButton ? null : (
          <Button
            className="w-full rounded-xl shadow-md shadow-primary/10 hover:shadow-primary/20"
            size="lg"
            variant="secondary"
            onClick={handleBackToItems}
          >
            <ArrowLeft className="size-4" />
            Back to selection
          </Button>
        )}

        <Separator className="bg-border/70" />

        <div className="flex-1 min-h-0 overflow-y-auto pr-1">
          {currentItem ? (
            <LayoutObjects />
          ) : (
            <p className="italic text-muted-foreground text-sm">Select an item to start.</p>
          )}
        </div>
      </div>
    </aside>
  );
}
