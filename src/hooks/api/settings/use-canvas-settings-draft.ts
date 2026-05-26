import { create } from 'zustand';

import type { CanvasSettings } from '@/types/canvas-settings';

interface CanvasSettingsDraftState {
  draft?: CanvasSettings;
  setDraft: (draft?: CanvasSettings) => void;
  clearDraft: () => void;
}

export const useCanvasSettingsDraft = create<CanvasSettingsDraftState>((set) => ({
  draft: undefined,
  setDraft: (draft) => set({ draft }),
  clearDraft: () => set({ draft: undefined })
}));
