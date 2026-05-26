import { create } from 'zustand';

import type { DataElement } from '@/const';

export interface BlocksState {
  blocks: DataElement[];
  setBlocks: (blocks: DataElement[]) => void;
}

export const useDraggableBlocks = create<BlocksState>((set) => ({
  blocks: [],
  setBlocks: (blocks) => set({ blocks })
}));
