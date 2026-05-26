import agent from '@/api/agent';
import type { ViewVersion } from '@/types/view';

interface ViewVersionsPayload {
  currentVersion?: number;
  publishVersion?: number;
  versions: ViewVersion[];
}

export async function fetchViewVersions(
  instanceZuid: string,
  viewZuid: string
): Promise<ViewVersionsPayload> {
  const [devResult, liveResult, versionsResult] = await Promise.allSettled([
    agent.views.getView(instanceZuid, viewZuid),
    agent.views.getView(instanceZuid, viewZuid, 'live'),
    agent.views.getViewVersions(instanceZuid, viewZuid)
  ]);

  const currentVersion =
    devResult.status === 'fulfilled' ? devResult.value.data.version : undefined;
  const publishVersion =
    liveResult.status === 'fulfilled' ? liveResult.value.data.version : undefined;

  const versions = (() => {
    if (versionsResult.status !== 'fulfilled') return [];
    const list = versionsResult.value.data ?? [];
    return list
      .slice()
      .sort((a, b) => (b.version ?? 0) - (a.version ?? 0));
  })();

  return { currentVersion, publishVersion, versions };
}
