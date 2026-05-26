import { create } from 'zustand';

export type CanvasViewport = 'desktop' | 'tablet' | 'mobile';

export const CANVAS_VIEWPORT_WIDTHS: Record<Exclude<CanvasViewport, 'desktop'>, number> = {
  tablet: 820,
  mobile: 430
};

export interface ToggleCanvasScreenState {
  canvasSize: CanvasViewport;
  setCanvas: (size: CanvasViewport) => void;
}

export const useToggleCanvasScreen = create<ToggleCanvasScreenState>((set) => ({
  canvasSize: 'desktop',
  setCanvas: (size) => set({ canvasSize: size })
}));
