import { useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import agent from '@/api/agent';
import { useMemberAccess } from '@/hooks/api/staff/use-member-access';
import type { ContentItemsResponse } from '@/types/item';

type MembershipScope = 'location' | 'division' | 'territory' | null;

const getMembershipScope = (label?: string): MembershipScope => {
  const value = (label ?? '').toLowerCase();
  if (value.includes('location')) return 'location';
  if (value.includes('division')) return 'division';
  if (value.includes('territor')) return 'territory';
  return null;
};

const fetchAllInFlight = new Map<string, boolean>();

export function useGetItems(
  instanceZUID?: string,
  modelZUID?: string,
  modelLabel?: string,
  limit = 100,
  options?: { fetchAll?: boolean }
) {
  const memberAccess = useMemberAccess();
  const membershipScope = getMembershipScope(modelLabel);
  const fetchAll = options?.fetchAll ?? false;
  const queryClient = useQueryClient();
  const queryKey = useMemo(
    // Keep the network cache keyed by identity + paging strategy only.
    // `modelLabel` changes should not trigger duplicate item fetches.
    () => ['items', instanceZUID, modelZUID, limit, fetchAll],
    [fetchAll, instanceZUID, limit, modelZUID]
  );
  const query = useQuery({
    enabled: Boolean(modelZUID),
    // eslint-disable-next-line @tanstack/query/exhaustive-deps
    queryKey,
    queryFn: async () => {
      if (!instanceZUID || !modelZUID) {
        return {
          data: [],
          _meta: {
            timestamp: new Date().toISOString(),
            totalResults: 0,
            start: 0,
            offset: 0,
            limit
          }
        };
      }

      const first = await agent.item.getItems(instanceZUID, modelZUID, limit);
      if (!fetchAll) return first;

      const totalResults = first._meta?.totalResults ?? first.data.length;
      const shouldTrustTotal = totalResults > first.data.length;
      if (shouldTrustTotal && first.data.length >= totalResults) return first;

      const pageSize = first._meta?.limit ?? limit;
      const flightKey = `${instanceZUID}:${modelZUID}:${pageSize}`;
      if (fetchAllInFlight.get(flightKey)) return first;

      fetchAllInFlight.set(flightKey, true);
      void (async () => {
        const all: typeof first.data = [...first.data];
        const seen = new Set(all.map((item) => item.meta?.ZUID).filter(Boolean));
        let safety = 0;

        try {
          while (safety < 200) {
            if (shouldTrustTotal && all.length >= totalResults) break;
            const next = await agent.item.getItems(
              instanceZUID,
              modelZUID,
              pageSize,
              all.length
            );
            const nextData = next.data ?? [];
            if (nextData.length === 0) break;
            let added = 0;
            nextData.forEach((item) => {
              const id = item.meta?.ZUID;
              if (!id || seen.has(id)) return;
              seen.add(id);
              all.push(item);
              added += 1;
            });
            if (added === 0) break;

            queryClient.setQueryData<ContentItemsResponse>(queryKey, (prev) => {
              if (!prev) return prev;
              const prevMeta = prev._meta ?? first._meta;
              return {
                ...prev,
                data: all,
                _meta: {
                  ...prevMeta,
                  totalResults: shouldTrustTotal
                    ? totalResults
                    : Math.max(prevMeta?.totalResults ?? 0, all.length),
                  start: 0,
                  offset: 0,
                  limit: pageSize
                }
              };
            });

            if (nextData.length < pageSize) break;
            safety += 1;
          }
        } finally {
          fetchAllInFlight.delete(flightKey);
        }
      })();

      return first;
    },
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 30,
    refetchOnWindowFocus: false,
    refetchOnMount: false
  });

  const filteredData = useMemo(() => {
    if (!query.data) return query.data;

    if (!membershipScope) {
      return query.data;
    }

    const items = query.data.data;
    if (items.length === 0) return query.data;

    const emptyResult = {
      ...query.data,
      data: [],
      _meta: {
        ...query.data._meta,
        totalResults: 0
      }
    };

    if (!memberAccess.isSuccess) {
      return emptyResult;
    }

    if (!memberAccess.isMember) {
      return emptyResult;
    }

    const allowedLocations = memberAccess.allowedLocations;
    const allowedDivisions = memberAccess.allowedDivisions;
    const allowedTerritories = memberAccess.allowedTerritories;
    const allowedSet =
      membershipScope === 'location'
        ? allowedLocations
        : membershipScope === 'division'
          ? allowedDivisions
          : allowedTerritories;

    if (allowedSet.size === 0) {
      return emptyResult;
    }

    const filteredItems = items.filter((item) => {
      if (allowedSet.has(item.meta.ZUID) || allowedSet.has(item.meta.masterZUID)) {
        return true;
      }
      const siblings = item.siblings ? Object.values(item.siblings) : [];
      return siblings.some((zuid) => allowedSet.has(zuid));
    });

    if (membershipScope === 'territory' && filteredItems.length === 0 && items.length > 0) {
      return query.data;
    }

    if (filteredItems.length === items.length) return query.data;

    return {
      ...query.data,
      data: filteredItems,
      _meta: {
        ...query.data._meta,
        totalResults: filteredItems.length
      }
    };
  }, [
    query.data,
    memberAccess.isSuccess,
    memberAccess.isMember,
    memberAccess.allowedLocations,
    memberAccess.allowedDivisions,
    memberAccess.allowedTerritories,
    membershipScope
  ]);

  return {
    ...query,
    data: filteredData
  };
}
