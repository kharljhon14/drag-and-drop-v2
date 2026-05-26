import { create } from 'zustand';

import { DEFAULT_INSTANCE_ID, warnOnInstanceMismatch } from '@/lib/instance-config';

export interface CurrentInstance {
  name: string;
  zuid: string;
  randomHash: string;
}

export interface CurrentInstanceState {
  currentInstance?: CurrentInstance;
  setCurrentInstance: (instance?: CurrentInstance) => void;
}

export const useCurrentInstance = create<CurrentInstanceState>((set) => ({
  currentInstance: undefined,
  setCurrentInstance: (instance) =>
    set((state) => {
      if (!instance) {
        return { currentInstance: undefined };
      }

      if (instance.zuid !== DEFAULT_INSTANCE_ID) {
        // Guard against accidentally switching instances in dev.
        warnOnInstanceMismatch(instance.zuid);
        return state;
      }

      return { currentInstance: instance };
    })
}));
