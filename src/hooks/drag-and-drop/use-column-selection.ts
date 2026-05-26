import { create } from 'zustand';

interface ColumnSelectionState {
  selectedColumnsElementId: string | null;
  selectedColumnIndex: number | null;
  setSelection: (columnsElementId: string, columnIndex: number) => void;
  clearSelection: () => void;
}

export const useColumnSelection = create<ColumnSelectionState>((set) => ({
  selectedColumnsElementId: null,
  selectedColumnIndex: null,
  setSelection: (columnsElementId, columnIndex) =>
    set((state) => {
      if (
        state.selectedColumnsElementId === columnsElementId &&
        state.selectedColumnIndex === columnIndex
      ) {
        return state;
      }
      return { selectedColumnsElementId: columnsElementId, selectedColumnIndex: columnIndex };
    }),
  clearSelection: () =>
    set((state) =>
      state.selectedColumnsElementId || state.selectedColumnIndex !== null
        ? { selectedColumnsElementId: null, selectedColumnIndex: null }
        : state
    )
}));
