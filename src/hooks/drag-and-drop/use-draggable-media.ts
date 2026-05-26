import { create } from 'zustand';

import type { DataElement } from '@/const';

export interface MediaState {
  images: DataElement[];
  videos: DataElement[];
  setImages: (images: DataElement[]) => void;
  setVideos: (videos: DataElement[]) => void;
}

export const useDraggableMedia = create<MediaState>((set) => ({
  images: [],
  videos: [],
  setImages: (images) => set({ images }),
  setVideos: (videos) => set({ videos })
}));
