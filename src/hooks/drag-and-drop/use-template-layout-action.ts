import { create } from 'zustand';

interface TemplateLayoutActionState {
  isApplying: boolean;
  applyTemplate?: (templateBasePath: string) => void;
  setIsApplying: (isApplying: boolean) => void;
  setApplyTemplate: (applyTemplate?: (templateBasePath: string) => void) => void;
}

export const useTemplateLayoutAction = create<TemplateLayoutActionState>((set) => ({
  isApplying: false,
  applyTemplate: undefined,
  setIsApplying: (isApplying) => set({ isApplying }),
  setApplyTemplate: (applyTemplate) => set({ applyTemplate })
}));
