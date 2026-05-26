import { create } from 'zustand';

interface LibrarySearchState {
  query: string;
  setQuery: (value: string) => void;
  clear: () => void;
}

export const useLibrarySearch = create<LibrarySearchState>((set) => ({
  query: '',
  setQuery: (value) => set({ query: value }),
  clear: () => set({ query: '' })
}));
