import { create } from 'zustand';

import type { DataElement } from '@/const';

export interface CanvasElementsState {
  canvasElements: DataElement[];
  past: DataElement[][];
  future: DataElement[][];
  isDirty: boolean;
  setCanvasElements: (
    elements: DataElement[] | ((prev: DataElement[]) => DataElement[]),
    options?: { markDirty?: boolean }
  ) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  markSaved: () => void;
}

export const useCanvasElements = create<CanvasElementsState>((set) => ({
  canvasElements: [],
  past: [],
  future: [],
  canUndo: false,
  canRedo: false,
  isDirty: false,

  setCanvasElements: (elements, options) =>
    set((state) => {
      const next =
        typeof elements === 'function' ? elements(state.canvasElements) : elements;

      if (next === state.canvasElements) {
        return state;
      }

      const shouldMarkDirty = options?.markDirty ?? true;
      if (!shouldMarkDirty) {
        return {
          canvasElements: next,
          past: [],
          future: [],
          canUndo: false,
          canRedo: false,
          isDirty: false
        };
      }

      const past = [...state.past, state.canvasElements];

      return {
        canvasElements: next,
        past,
        future: [],
        canUndo: past.length > 0,
        canRedo: false,
        isDirty: true
      };
    }),
  undo: () =>
    set((state) => {
      if (state.past.length === 0) return state;

      const previous = state.past[state.past.length - 1];
      const past = state.past.slice(0, -1);
      const future = [state.canvasElements, ...state.future];

      return {
        canvasElements: previous,
        past,
        future,
        canUndo: past.length > 0,
        canRedo: future.length > 0,
        isDirty: true
      };
    }),
  redo: () =>
    set((state) => {
      if (state.future.length === 0) return state;

      const next = state.future[0];
      const future = state.future.slice(1);
      const past = [...state.past, state.canvasElements];

      return {
        canvasElements: next,
        past,
        future,
        canUndo: past.length > 0,
        canRedo: future.length > 0,
        isDirty: true
      };
    }),
  markSaved: () =>
    set((state) => (state.isDirty ? { isDirty: false } : state))
}));
