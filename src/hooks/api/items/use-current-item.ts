import { create } from 'zustand';

export interface CurrentItem {
  name: string;
  zuid: string;
  path?: string | null;
  kind?: 'item' | 'template';
}

export interface CurrentModelState {
  currentItem?: CurrentItem;
  setCurrentItem: (model?: CurrentItem) => void;
}

export const useCurrentItem = create<CurrentModelState>((set) => ({
  currentItem: undefined,
  setCurrentItem: (item) => set({ currentItem: item })
}));
