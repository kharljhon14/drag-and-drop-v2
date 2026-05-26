import { create } from 'zustand';

interface BlockUpdateState {
  updatingCounts: Record<string, number>;
  startUpdating: (elementId: string) => void;
  stopUpdating: (elementId: string) => void;
}

export const useBlockUpdateStatus = create<BlockUpdateState>((set) => ({
  updatingCounts: {},
  startUpdating: (elementId) =>
    set((state) => {
      const current = state.updatingCounts[elementId] ?? 0;
      return {
        updatingCounts: {
          ...state.updatingCounts,
          [elementId]: current + 1
        }
      };
    }),
  stopUpdating: (elementId) =>
    set((state) => {
      const current = state.updatingCounts[elementId] ?? 0;
      if (current <= 1) {
        // Remove empty entries to keep the map compact.
        const { [elementId]: _removed, ...rest } = state.updatingCounts;
        return { updatingCounts: rest };
      }
      return {
        updatingCounts: {
          ...state.updatingCounts,
          [elementId]: current - 1
        }
      };
    })
}));
