import { create } from 'zustand';

export type AppToastType = 'success' | 'error' | 'info';

export interface AppToast {
  id: string;
  type: AppToastType;
  title: string;
  description?: string;
  durationMs: number;
}

interface AppToastInput {
  type: AppToastType;
  title: string;
  description?: string;
  durationMs?: number;
}

interface AppToastState {
  toasts: AppToast[];
  push: (input: AppToastInput) => string;
  dismiss: (id: string) => void;
  clear: () => void;
}

let toastCounter = 0;
const nextToastId = () => `${Date.now()}-${toastCounter += 1}`;

export const useAppToast = create<AppToastState>((set) => ({
  toasts: [],
  push: ({ type, title, description, durationMs = 3200 }) => {
    const id = nextToastId();
    set((state) => ({
      toasts: [{ id, type, title, description, durationMs }, ...state.toasts].slice(0, 5)
    }));
    return id;
  },
  dismiss: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((toast) => toast.id !== id)
    })),
  clear: () => set({ toasts: [] })
}));

export const appToast = {
  success: (title: string, description?: string, durationMs?: number) =>
    useAppToast.getState().push({
      type: 'success',
      title,
      description,
      durationMs
    }),
  error: (title: string, description?: string, durationMs?: number) =>
    useAppToast.getState().push({
      type: 'error',
      title,
      description,
      durationMs
    }),
  info: (title: string, description?: string, durationMs?: number) =>
    useAppToast.getState().push({
      type: 'info',
      title,
      description,
      durationMs
    }),
  dismiss: (id: string) => useAppToast.getState().dismiss(id),
  clear: () => useAppToast.getState().clear()
};

