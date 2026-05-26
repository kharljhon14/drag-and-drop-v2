import { create } from 'zustand';

export interface SelectedElementState {
  selectedElementId?: string;
  setSelectedElementId: (id?: string) => void;
}

export const useSelectedElement = create<SelectedElementState>((set) => ({
  selectedElementId: undefined,
  setSelectedElementId: (id) => set({ selectedElementId: id })
}));
