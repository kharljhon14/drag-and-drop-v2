import { create } from 'zustand';

export interface PreviewModeState {
  isPreviewing: boolean;
  setPreviewing: (value: boolean) => void;
  togglePreview: () => void;
}

export const usePreviewMode = create<PreviewModeState>((set) => ({
  isPreviewing: false,
  setPreviewing: (value) => set({ isPreviewing: value }),
  togglePreview: () => set((state) => ({ isPreviewing: !state.isPreviewing }))
}));
