import { useMemo } from 'react';

import { useCanvasSettings } from './use-canvas-settings';
import { useCanvasSettingsDraft } from './use-canvas-settings-draft';

const uniq = (values: string[]) => Array.from(new Set(values));

const normalizeClassList = (entries: Array<{ name?: string }>) =>
  uniq(
    entries
      .map((entry) => String(entry?.name ?? '').trim())
      .filter((entry) => entry.length > 0)
  );

export function useClassListSettings() {
  const settingsQuery = useCanvasSettings();
  const draftSettings = useCanvasSettingsDraft((state) => state.draft);
  const settings = draftSettings ?? settingsQuery.data?.settings;

  const classNames = useMemo(() => {
    if (!settings?.classLists) return [];
    return normalizeClassList(settings.classLists).sort((a, b) => a.localeCompare(b));
  }, [settings?.classLists]);

  // Class suggestions are intentionally settings-driven (app-freestyle stores
  // classLists in /z/layouts/settings.json) to avoid expensive CSS scraping.
  return {
    data: classNames,
    isLoading: settingsQuery.isLoading,
    isSuccess: settingsQuery.isSuccess,
    isError: settingsQuery.isError
  };
}
