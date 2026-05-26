import { create } from 'zustand';

export interface PreviewKeyState {
  previewKey?: string;
  setPreviewKey: (key?: string) => void;
}

export const usePreviewKey = create<PreviewKeyState>((set) => ({
  setPreviewKey: (key) => set({ previewKey: key })
}));
