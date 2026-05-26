import { create } from 'zustand';

export interface GetMatchingViewsState {
  viewJsonZUID?: string;
  viewZhtmlZUID?: string;
  setViewFiles: (viewJsonZUID?: string, viewZhtmlZUID?: string) => void;
}

export const useMatchingViews = create<GetMatchingViewsState>((set) => ({
  setViewFiles: (viewJsonZUID, viewZhtmlZUID) => set({ viewJsonZUID, viewZhtmlZUID })
}));
