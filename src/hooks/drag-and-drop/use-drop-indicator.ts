import { create } from 'zustand';

export interface DropIndicator {
  containerId: string;
  index: number;
}

export interface DropIndicatorState {
  indicator?: DropIndicator;
  setIndicator: (indicator?: DropIndicator) => void;
}

export const useDropIndicator = create<DropIndicatorState>((set) => ({
  indicator: undefined,
  setIndicator: (indicator) =>
    set((state) => {
      const current = state.indicator;

      if (!current && !indicator) return state;
      if (
        current
        && indicator
        && current.containerId === indicator.containerId
        && current.index === indicator.index
      ) {
        return state;
      }

      return { indicator };
    })
}));
