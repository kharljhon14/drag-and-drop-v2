import { CheckCircle2, Loader2 } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useState } from 'react';

import type { DataElement } from '@/const';
import { cn } from '@/lib/utils';

import { Button } from '../ui/button';
import { DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
import { Input } from '../ui/input';

const INITIAL_VISIBLE_COUNT = 18;

const buildPreviewUrl = (raw?: string) => {
  const value = String(raw ?? '').trim();
  if (!value) return '';
  try {
    const url = new URL(value);
    const isZestyMedia =
      url.hostname.includes('media.zestyio.com') || url.hostname.includes('media.zesty.site');
    if (!isZestyMedia) return value;
    if (!url.searchParams.has('width')) {
      url.searchParams.set('width', '360');
    }
    return url.toString();
  } catch {
    return value;
  }
};

const isSelectedOption = (option: DataElement, selectedValue: string) => {
  const value = selectedValue.trim();
  if (!value) return false;
  const id = String(option.id ?? '').trim();
  const url = String(option.obj.content ?? '').trim();
  return value === id || value === url;
};

interface Props {
  kind: 'image' | 'video' | 'media';
  options: DataElement[];
  selectedValue: string;
  isLoading: boolean;
  isError: boolean;
  uploadPending: boolean;
  open: boolean;
  onSelectedValueChange: (value: string) => void;
  onUploadClick: () => void;
  onApply: () => void;
  onClose: () => void;
}

export function MediaLibraryPicker({
  kind,
  options,
  selectedValue,
  isLoading,
  isError,
  uploadPending,
  open,
  onSelectedValueChange,
  onUploadClick,
  onApply,
  onClose
}: Props) {
  const [search, setSearch] = useState('');
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_COUNT);
  const [ready, setReady] = useState(false);
  const deferredSearch = useDeferredValue(search);

  useEffect(() => {
    if (!open) {
      setSearch('');
      setVisibleCount(INITIAL_VISIBLE_COUNT);
      setReady(false);
      return;
    }
    const frameId = window.requestAnimationFrame(() => setReady(true));
    return () => window.cancelAnimationFrame(frameId);
  }, [open]);

  useEffect(() => {
    setVisibleCount(INITIAL_VISIBLE_COUNT);
  }, [deferredSearch]);

  const filteredOptions = useMemo(() => {
    if (!open || !ready) return [] as DataElement[];
    if (!deferredSearch.trim()) return options;
    const needle = deferredSearch.toLowerCase();
    return options.filter((option) => option.name.toLowerCase().includes(needle));
  }, [deferredSearch, open, options, ready]);

  const displayedOptions = useMemo(
    () => filteredOptions.slice(0, visibleCount),
    [filteredOptions, visibleCount]
  );

  const selectedCount = selectedValue.trim() ? 1 : 0;
  const totalMatches = filteredOptions.length;
  const shownMatches = displayedOptions.length;
  const label =
    kind === 'image' ? 'image' : kind === 'video' ? 'video' : 'media';

  return (
    <div className="flex max-h-[80vh] flex-col">
      <div className="border-b border-border/70 px-5 pb-4 pt-5 pr-10">
        <DialogHeader className="gap-1">
          <DialogTitle>{kind === 'image' ? 'Select image' : kind === 'video' ? 'Select video' : 'Select media'}</DialogTitle>
          <DialogDescription>Choose a file from your media library.</DialogDescription>
        </DialogHeader>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>
            {selectedCount} selected · {shownMatches} shown / {totalMatches}
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onUploadClick}
              disabled={uploadPending}
            >
              {uploadPending ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Uploading...
                </>
              ) : (
                'Upload to Media'
              )}
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={onApply}
              disabled={!selectedValue.trim()}
            >
              Done
            </Button>
          </div>
        </div>
        <div className="mt-3">
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={`Search ${label}...`}
          />
        </div>
      </div>

      <div className="flex-1 overflow-auto px-5 py-4">
        <div className="space-y-3">
          {(!ready || isLoading) && (
            <p className="flex w-full items-center justify-center gap-2 text-xs text-muted-foreground">
              <span className="inline-block h-4 w-4 rounded-full border-2 border-muted/60 border-t-muted-foreground animate-spin" />
              Loading files…
            </p>
          )}
          {isError && <p className="text-xs text-red-500">Failed to load files.</p>}
          {ready && !isLoading && filteredOptions.length === 0 && (
            <p className="text-xs text-muted-foreground">No files found.</p>
          )}
          {displayedOptions.length > 0 && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {displayedOptions.map((option) => {
                const preview = buildPreviewUrl(option.obj.previewImage ?? option.obj.content);
                const selected = isSelectedOption(option, selectedValue);
                return (
                  <Button
                    key={option.id}
                    variant="ghost"
                    className={cn(
                      'relative h-auto w-full flex-col items-start gap-3 rounded-xl border border-border/70 p-3 text-left whitespace-normal shadow-sm transition',
                      'hover:border-primary/40 hover:bg-primary/[0.05] hover:shadow-md',
                      selected && 'border-primary bg-primary/[0.08] ring-2 ring-primary/35 shadow-md'
                    )}
                    onClick={() => onSelectedValueChange(String(option.obj.content ?? '').trim())}
                  >
                    <div className="relative h-40 w-full rounded-lg border border-border/70 bg-background flex items-center justify-center overflow-hidden">
                      {preview ? (
                        <img
                          src={preview}
                          alt={option.name}
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <div className="text-xs text-muted-foreground">No preview</div>
                      )}
                      {selected && (
                        <div className="absolute right-2 top-2 flex items-center gap-1 rounded-full bg-primary px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-primary-foreground shadow-sm">
                          <CheckCircle2 className="size-3" />
                          Selected
                        </div>
                      )}
                    </div>
                    <span className="w-full text-xs leading-5 text-foreground line-clamp-2 break-words">
                      {option.name}
                    </span>
                  </Button>
                );
              })}
            </div>
          )}
          {filteredOptions.length > visibleCount && (
            <Button
              variant="outline"
              className="w-full"
              onClick={() => setVisibleCount((count) => count + INITIAL_VISIBLE_COUNT)}
            >
              Load more
            </Button>
          )}
          <div className="flex justify-end">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onClose}
            >
              Cancel
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
