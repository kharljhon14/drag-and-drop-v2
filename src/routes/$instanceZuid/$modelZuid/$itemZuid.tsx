import { useQuery } from '@tanstack/react-query';
import { createFileRoute, useRouterState } from '@tanstack/react-router';
import { useEffect, useMemo, useRef } from 'react';

import agent from '@/api/agent';
import { useCurrentInstance } from '@/hooks/api/accounts/use-current-instance';
import { useGetInstances } from '@/hooks/api/accounts/use-get-instances';
import { useCurrentItem } from '@/hooks/api/items/use-current-item';
import { useGetItems } from '@/hooks/api/items/use-get-items';
import { useCurrentModel } from '@/hooks/api/models/use-current-model';
import { useGetEditableModels } from '@/hooks/api/models/use-get-editable-models';
import { DEFAULT_INSTANCE_ID, warnOnInstanceMismatch } from '@/lib/instance-config';

import { RouteComponent } from '../../index';

const SELECTED_PROPERTY_STORAGE_KEY = 'tsa:lastItemListSearch';
const PROPERTY_MODEL_ZUIDS = {
  territory: '6-deab97cfd9-wb5km4',
  division: '6-acb19a94bd-4q8ftj',
  location: '6-b4c9aba69c-h2nqvm'
} as const;

const splitItemRouteParam = (value: string) => {
  const ampIndex = value.indexOf('&');
  const queryIndex = value.indexOf('?');
  const splitIndex =
    ampIndex === -1
      ? queryIndex
      : queryIndex === -1
        ? ampIndex
        : Math.min(ampIndex, queryIndex);

  if (splitIndex === -1) {
    return {
      itemZuid: value,
      suffix: ''
    };
  }

  return {
    itemZuid: value.slice(0, splitIndex),
    suffix: value.slice(splitIndex + 1)
  };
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
  params: URLSearchParams,
  fallback?: {
    location?: string | null;
    scope?: keyof typeof PROPERTY_MODEL_ZUIDS | null;
  }
) => {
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

export const Route = createFileRoute('/$instanceZuid/$modelZuid/$itemZuid')({
  component: InstanceModelItemRoute
});

function InstanceModelItemRoute() {
  const { instanceZuid: routeInstanceZuid, modelZuid, itemZuid: routeItemZuid } = Route.useParams();
  const routeSearch = useRouterState({
    select: (state) => state.location.search
  });
  const instanceZuid = DEFAULT_INSTANCE_ID;
  const { itemZuid, suffix } = useMemo(
    () => splitItemRouteParam(routeItemZuid),
    [routeItemZuid]
  );
  const selectionSearchParams = useMemo(() => {
    const params = toSearchParams(routeSearch);

    if (!params.toString() && suffix) {
      const suffixParams = new URLSearchParams(suffix);
      suffixParams.forEach((value, key) => {
        params.set(key, value);
      });
    }

    return params;
  }, [routeSearch, suffix]);
  const routeSelectionScope = useMemo(() => getScopeForModelZuid(modelZuid), [modelZuid]);

  const { currentInstance, setCurrentInstance } = useCurrentInstance();
  const { currentModel, setCurrentModel } = useCurrentModel();
  const { currentItem, setCurrentItem } = useCurrentItem();
  const itemLookupRef = useRef<string | null>(null);

  const instancesQuery = useGetInstances();
  const modelsQuery = useGetEditableModels(instanceZuid);
  const itemsQuery = useGetItems(instanceZuid, modelZuid, currentModel?.label, 250, {
    fetchAll: true
  });
  const itemQuery = useQuery({
    enabled: Boolean(modelZuid && itemZuid),
    queryKey: ['item', instanceZuid, modelZuid, itemZuid],
    queryFn: () => agent.item.getItem(instanceZuid, modelZuid, itemZuid),
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 30,
    refetchOnWindowFocus: false,
    refetchOnMount: false
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const normalizedTarget = normalizeSelectionTarget(selectionSearchParams, {
      location: routeSelectionScope ? itemZuid : null,
      scope: routeSelectionScope
    });
    if (!normalizedTarget) return;
    window.sessionStorage.setItem(SELECTED_PROPERTY_STORAGE_KEY, normalizedTarget);
  }, [itemZuid, routeSelectionScope, selectionSearchParams]);

  useEffect(() => {
    if (routeInstanceZuid && routeInstanceZuid !== instanceZuid) {
      warnOnInstanceMismatch(routeInstanceZuid);
    }
    if (currentInstance?.zuid !== instanceZuid) {
      setCurrentInstance(undefined);
    }
    if (currentModel?.zuid !== modelZuid) {
      setCurrentModel(undefined);
    }
    if (currentItem?.zuid && currentModel?.zuid && currentModel.zuid !== modelZuid) {
      setCurrentItem(undefined);
    }
  }, [
    instanceZuid,
    routeInstanceZuid,
    modelZuid,
    routeItemZuid,
    currentInstance?.zuid,
    currentModel?.zuid,
    currentItem?.zuid,
    setCurrentInstance,
    setCurrentModel,
    setCurrentItem
  ]);

  useEffect(() => {
    if (!instancesQuery.isSuccess) return;

    const instance = instancesQuery.data.data.find((entry) => entry.ZUID === instanceZuid);
    if (!instance) {
      warnOnInstanceMismatch(instanceZuid);
      setCurrentInstance(undefined);
      return;
    }

    if (
      currentInstance?.zuid === instance.ZUID &&
      currentInstance?.randomHash === instance.randomHashID
    ) {
      return;
    }

    setCurrentInstance({
      name: instance.name,
      zuid: instance.ZUID,
      randomHash: instance.randomHashID
    });
  }, [
    instancesQuery.isSuccess,
    instancesQuery.data,
    instanceZuid,
    setCurrentInstance,
    currentInstance?.zuid,
    currentInstance?.randomHash
  ]);

  useEffect(() => {
    if (!modelsQuery.isSuccess || !modelsQuery.data) return;

    const model = modelsQuery.data.data.find((entry) => entry.ZUID === modelZuid);
    if (!model) {
      setCurrentModel(undefined);
      return;
    }

    const permission = modelsQuery.permissionsByModel?.[model.ZUID];

    if (
      currentModel?.zuid === model.ZUID &&
      currentModel?.label === model.label &&
      currentModel?.canUpdate === permission?.canUpdate &&
      currentModel?.canRead === permission?.canRead
    ) {
      return;
    }

    setCurrentModel({
      label: model.label,
      zuid: model.ZUID,
      canRead: permission?.canRead,
      canUpdate: permission?.canUpdate
    });
  }, [
    modelsQuery.isSuccess,
    modelsQuery.data,
    modelsQuery.permissionsByModel,
    modelZuid,
    setCurrentModel,
    currentModel?.zuid,
    currentModel?.label,
    currentModel?.canUpdate,
    currentModel?.canRead
  ]);

  useEffect(() => {
    if (!itemsQuery.isSuccess || !itemsQuery.data) return;

    const item = itemsQuery.data.data.find((entry) => {
      if (entry.meta.ZUID === itemZuid) return true;
      if (entry.meta.masterZUID === itemZuid) return true;
      const siblings = entry.siblings ? Object.values(entry.siblings) : [];
      return siblings.includes(itemZuid);
    });
    if (!item) {
      if (currentItem?.zuid === itemZuid) return;
      if (itemLookupRef.current === itemZuid) return;
      itemLookupRef.current = itemZuid;
      let isActive = true;
      const fetchItem = async () => {
        try {
          const response = await agent.item.getItem(instanceZuid, modelZuid, itemZuid);
          if (!isActive || !response?.data) return;
          const name =
            response.data.web.metaTitle || response.data.data?.name || response.data.meta.ZUID;
          setCurrentItem({
            name,
            zuid: response.data.meta.ZUID,
            path: response.data.web.path,
            kind: 'item'
          });
        } catch {
          // keep current item unset when fetch fails
        }
      };
      void fetchItem();
      return () => {
        isActive = false;
      };
    }

    if (itemLookupRef.current !== itemZuid) {
      itemLookupRef.current = itemZuid;
    }

    const name = item.web.metaTitle || item.data?.name || item.meta.ZUID;
    if (
      currentItem?.zuid === item.meta.ZUID &&
      currentItem?.name === name &&
      currentItem?.path === item.web.path
    ) {
      return;
    }

    setCurrentItem({
      name,
      zuid: item.meta.ZUID,
      path: item.web.path,
      kind: 'item'
    });
  }, [
    itemsQuery.isSuccess,
    itemsQuery.data,
    itemZuid,
    setCurrentItem,
    currentItem?.zuid,
    currentItem?.name,
    currentItem?.path,
    instanceZuid,
    modelZuid
  ]);

  useEffect(() => {
    if (!itemQuery.isSuccess || !itemQuery.data?.data) return;
    const item = itemQuery.data.data;
    const name = item.web.metaTitle || item.data?.name || item.meta.ZUID;
    if (
      currentItem?.zuid === item.meta.ZUID &&
      currentItem?.name === name &&
      currentItem?.path === item.web.path
    ) {
      return;
    }
    setCurrentItem({
      name,
      zuid: item.meta.ZUID,
      path: item.web.path,
      kind: 'item'
    });
  }, [
    itemQuery.isSuccess,
    itemQuery.data,
    currentItem?.zuid,
    currentItem?.name,
    currentItem?.path,
    setCurrentItem
  ]);

  return <RouteComponent />;
}
