import { create } from 'zustand';

interface CanvasLoadingState {
  isCanvasLoading: boolean;
  setCanvasLoading: (loading: boolean) => void;
}

export const useCanvasLoading = create<CanvasLoadingState>((set) => ({
  isCanvasLoading: false,
  setCanvasLoading: (loading) => set({ isCanvasLoading: loading })
}));
