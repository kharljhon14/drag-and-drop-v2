import { create } from 'zustand';

import type { DataElement } from '@/const';

export interface ActiveDragElementState {
  activeElement?: DataElement;
  setActiveElement: (element?: DataElement) => void;
}

export const useActiveDragElement = create<ActiveDragElementState>((set) => ({
  activeElement: undefined,
  setActiveElement: (element) => set({ activeElement: element })
}));
