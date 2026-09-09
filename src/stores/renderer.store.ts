import { create } from 'zustand';

export interface FileEntry {
  name: string;
  path: string;
  isDir: boolean;
  children?: FileEntry[];
  expanded?: boolean;
}

interface RendererState {
  rootFolders: FileEntry[];
  selectedFilePath: string | null;
  addFolder: (folder: FileEntry) => void;
  removeFolder: (path: string) => void;
  selectFile: (path: string) => void;
  toggleFolder: (path: string) => void;
}

export const useRendererStore = create<RendererState>((set) => ({
  rootFolders: [],
  selectedFilePath: null,

  addFolder: (folder) => {
    set((state) => ({
      rootFolders: state.rootFolders.some(f => f.path === folder.path)
        ? state.rootFolders
        : [...state.rootFolders, { ...folder, expanded: true }],
    }));
  },

  removeFolder: (path) => {
    set((state) => ({ rootFolders: state.rootFolders.filter(f => f.path !== path) }));
  },

  selectFile: (path) => set({ selectedFilePath: path }),

  toggleFolder: (path) => {
    const toggle = (entries: FileEntry[]): FileEntry[] =>
      entries.map(e => e.path === path
        ? { ...e, expanded: !e.expanded }
        : { ...e, children: e.children ? toggle(e.children) : undefined }
      );
    set((state) => ({ rootFolders: toggle(state.rootFolders) }));
  },
}));
