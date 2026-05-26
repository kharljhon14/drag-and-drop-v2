import { useMemo } from 'react';

import { useViewVersions } from '@/hooks/api/views/use-view-versions';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from './ui/select';

const formatVersionDate = (value?: string) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString();
};

export default function VersionSelect() {
  const { currentVersion, publishVersion, versions, setVersion, setIsPublished } =
    useViewVersions();

  const sorted = useMemo(
    () => versions.slice().sort((a, b) => (b.version ?? 0) - (a.version ?? 0)),
    [versions]
  );

  if (!currentVersion || sorted.length === 0) {
    return null;
  }

  return (
    <Select
      value={String(currentVersion)}
      onValueChange={(value) => {
        const next = Number(value);
        if (Number.isNaN(next) || next === currentVersion) return;
        setVersion({ currentVersion: next });
        setIsPublished(false);
      }}
    >
      <SelectTrigger
        size="sm"
        className="min-w-[130px] cursor-pointer rounded-full border-transparent bg-background/80 shadow-sm"
      >
        <SelectValue>{`v${currentVersion}`}</SelectValue>
      </SelectTrigger>
      <SelectContent align="end">
        {sorted.map((entry) => (
          <SelectItem
            key={entry.ZUID ?? entry.version}
            value={String(entry.version)}
            className="group cursor-pointer"
          >
            <div className="flex w-full items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <span className="font-semibold">v{entry.version}</span>
                {publishVersion === entry.version && (
                  <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-300">
                    Published
                  </span>
                )}
              </div>
              {entry.updatedAt && (
                <span className="text-xs text-muted-foreground transition-colors group-hover:text-white group-data-[highlighted]:text-white">
                  {formatVersionDate(entry.updatedAt)}
                </span>
              )}
            </div>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
