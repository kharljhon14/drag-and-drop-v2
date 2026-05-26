import { create } from 'zustand';

import type { ViewVersion } from '@/types/view';

export interface ViewVersionsState {
  currentVersion?: number;
  publishVersion?: number;
  versions: ViewVersion[];
  isPublished: boolean | null;
  setVersion: (versionProps: Partial<ViewVersionsState>) => void;
  setIsPublished: (isPublished: boolean | null) => void;
  clearVersion: () => void;
}

export const useViewVersions = create<ViewVersionsState>((set) => ({
  currentVersion: undefined,
  publishVersion: undefined,
  versions: [],
  isPublished: null,
  setVersion: (versionProps) =>
    set((state) => {
      const next = { ...state, ...versionProps };
      const isSame =
        next.currentVersion === state.currentVersion &&
        next.publishVersion === state.publishVersion &&
        next.versions === state.versions &&
        next.isPublished === state.isPublished;
      return isSame ? state : next;
    }),
  setIsPublished: (isPublished) =>
    set((state) => (state.isPublished === isPublished ? state : { isPublished })),
  clearVersion: () =>
    set({ currentVersion: undefined, publishVersion: undefined, versions: [], isPublished: null })
}));
