import { create } from 'zustand';

export interface CurrentModel {
  label: string;
  zuid: string;
  canRead?: boolean;
  canUpdate?: boolean;
}

export interface CurrentModelState {
  currentModel?: CurrentModel;
  setCurrentModel: (model?: CurrentModel) => void;
}

export const useCurrentModel = create<CurrentModelState>((set) => ({
  currentModel: undefined,
  setCurrentModel: (model) => set({ currentModel: model })
}));
