import { create } from 'zustand';

export interface ToggleSideMenuState {
  isOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
}

export const useToggleSideMenu = create<ToggleSideMenuState>((set) => ({
  isOpen: true,
  onOpen: () => set({ isOpen: true }),
  onClose: () => set({ isOpen: false })
}));
