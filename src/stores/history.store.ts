import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface HistoryEntry {
  id: string;
  timestamp: number; // Date.now()
  imageName: string;
  modelId: string;
  modelDisplayName: string;
  status: 'completed' | 'failed' | 'cancelled';
  durationSeconds: number;
}

interface HistoryState {
  entries: HistoryEntry[];
  addEntry: (entry: Omit<HistoryEntry, 'id'>) => void;
  clearHistory: () => void;
}

export const useHistoryStore = create<HistoryState>()(
  persist(
    (set) => ({
      entries: [],
      addEntry: (entry) => {
        const id = `hist-${Date.now()}-${Math.random().toString(36).substr(2,4)}`;
        set((state) => ({ entries: [{ id, ...entry }, ...state.entries].slice(0, 50) }));
      },
      clearHistory: () => set({ entries: [] }),
    }),
    { name: 'zenith-history' }
  )
);
