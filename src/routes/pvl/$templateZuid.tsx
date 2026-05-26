import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { useEffect } from 'react';

import agent from '@/api/agent';
import { useCurrentInstance } from '@/hooks/api/accounts/use-current-instance';
import { useGetInstances } from '@/hooks/api/accounts/use-get-instances';
import { useCurrentItem } from '@/hooks/api/items/use-current-item';
import { useCurrentModel } from '@/hooks/api/models/use-current-model';
import { useGetEditableModels } from '@/hooks/api/models/use-get-editable-models';
import { DEFAULT_INSTANCE_ID, warnOnInstanceMismatch } from '@/lib/instance-config';
import { getTemplateMetaEntries } from '@/lib/pvl-templates';

import { RouteComponent } from '../index';

export const Route = createFileRoute('/pvl/$templateZuid')({
  component: TemplateRoute
});

function TemplateRoute() {
  const { templateZuid } = Route.useParams();
  const instanceZuid = DEFAULT_INSTANCE_ID;

  const { currentInstance, setCurrentInstance } = useCurrentInstance();
  const { currentModel, setCurrentModel } = useCurrentModel();
  const { currentItem, setCurrentItem } = useCurrentItem();

  const instancesQuery = useGetInstances();
  const modelsQuery = useGetEditableModels(instanceZuid);
  const templateMetaQuery = useQuery({
    enabled: Boolean(instanceZuid && templateZuid),
    queryKey: ['template-meta-route', instanceZuid, templateZuid],
    queryFn: async () => {
      const response = await agent.views.getViews(instanceZuid);
      return getTemplateMetaEntries(response.data).find((entry) => entry.zuid === templateZuid) ?? null;
    },
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 30,
    refetchOnWindowFocus: false,
    refetchOnMount: false
  });

  useEffect(() => {
    if (currentInstance?.zuid === instanceZuid) return;
    setCurrentInstance(undefined);
  }, [currentInstance?.zuid, instanceZuid, setCurrentInstance]);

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
    currentInstance?.randomHash,
    currentInstance?.zuid,
    instanceZuid,
    instancesQuery.data,
    instancesQuery.isSuccess,
    setCurrentInstance
  ]);

  useEffect(() => {
    const meta = templateMetaQuery.data;
    const modelZuid =
      meta?.availableToModels.find((value) => Boolean(value.trim())) ??
      currentModel?.zuid ??
      '';
    const models = modelsQuery.data?.data ?? [];
    if (!modelsQuery.isSuccess || models.length === 0 || !modelZuid) return;

    const model = models.find((entry) => entry.ZUID === modelZuid);
    if (!model) return;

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
    currentModel?.canRead,
    currentModel?.canUpdate,
    currentModel?.label,
    currentModel?.zuid,
    modelsQuery.data,
    modelsQuery.isSuccess,
    modelsQuery.permissionsByModel,
    setCurrentModel,
    templateMetaQuery.data
  ]);

  useEffect(() => {
    const templateName = templateMetaQuery.data?.name ?? templateZuid;
    if (
      currentItem?.zuid === templateZuid &&
      currentItem?.name === templateName &&
      currentItem?.path === null
    ) {
      return;
    }

    setCurrentItem({
      name: templateName,
      zuid: templateZuid,
      path: null,
      kind: 'template'
    });
  }, [
    currentItem?.kind,
    currentItem?.name,
    currentItem?.path,
    currentItem?.zuid,
    setCurrentItem,
    templateMetaQuery.data,
    templateZuid
  ]);

  return <RouteComponent />;
}
