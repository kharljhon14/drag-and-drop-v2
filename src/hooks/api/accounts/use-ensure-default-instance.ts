import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import agent from '@/api/agent';
import { DEFAULT_INSTANCE_ID, warnOnInstanceMismatch } from '@/lib/instance-config';

import { useCurrentInstance } from './use-current-instance';
import { useGetInstances } from './use-get-instances';

export function useEnsureDefaultInstance() {
  const queryClient = useQueryClient();
  const instancesQuery = useGetInstances();
  const { currentInstance, setCurrentInstance } = useCurrentInstance();

  useEffect(() => {
    if (!instancesQuery.isSuccess) return;

    const instance = instancesQuery.data.data.find(
      (entry) => entry.ZUID === DEFAULT_INSTANCE_ID
    );
    if (!instance) {
      warnOnInstanceMismatch(DEFAULT_INSTANCE_ID);
      return;
    }

    const modelsQueryKey = ['models', instance.ZUID];
    const modelsState = queryClient.getQueryState(modelsQueryKey);
    if (!modelsState) {
      queryClient.prefetchQuery({
        queryKey: modelsQueryKey,
        queryFn: () => agent.model.getModels(instance.ZUID)
      });
    }

    if (
      currentInstance?.zuid === instance.ZUID &&
      currentInstance?.randomHash === instance.randomHashID
    ) {
      return;
    }

    // Force the app to the default instance for model/item selection.
    setCurrentInstance({
      name: instance.name,
      zuid: instance.ZUID,
      randomHash: instance.randomHashID
    });
  }, [
    instancesQuery.isSuccess,
    instancesQuery.data,
    queryClient,
    currentInstance?.zuid,
    currentInstance?.randomHash,
    setCurrentInstance
  ]);
}
