import { create } from 'zustand';

export interface FileEntry {
  name: string;
  path: string;
  isDir: boolean;
  children?: FileEntry[];
}

export interface OpenedRenderFile {
  path: string;
  name: string;
  type: 'obj' | 'glb' | 'ply';
}

interface RendererState {
  rootFolders: FileEntry[];
  selectedFilePath: string | null;
  openedFiles: OpenedRenderFile[];
  expandedPaths: Record<string, boolean>;
  addFolder: (folder: FileEntry) => void;
  removeFolder: (path: string) => void;
  selectFile: (path: string | null) => void;
  openFile: (file: OpenedRenderFile) => void;
  closeFile: (path: string) => void;
  toggleFolder: (path: string) => void;
  isExpanded: (path: string) => boolean;
  collapseAll: () => void;
  setFolderChildren: (path: string, children: FileEntry[]) => void;
}

export const normalizePath = (p: string): string => p.replace(/\\/g, '/').toLowerCase();

export const useRendererStore = create<RendererState>((set, get) => ({
  rootFolders: [],
  selectedFilePath: null,
  openedFiles: [],
  expandedPaths: {},

  addFolder: (folder) => {
    const norm = normalizePath(folder.path);
    set((state) => ({
      rootFolders: state.rootFolders.some((f) => normalizePath(f.path) === norm)
        ? state.rootFolders
        : [...state.rootFolders, folder],
      expandedPaths: {
        ...state.expandedPaths,
        [norm]: true,
      },
    }));
  },

  removeFolder: (path) => {
    const norm = normalizePath(path);
    set((state) => ({
      rootFolders: state.rootFolders.filter((f) => normalizePath(f.path) !== norm),
    }));
  },

  selectFile: (path) => set({ selectedFilePath: path }),

  openFile: (file) => {
    const norm = normalizePath(file.path);
    set((state) => ({
      selectedFilePath: file.path,
      openedFiles: state.openedFiles.some((f) => normalizePath(f.path) === norm)
        ? state.openedFiles
        : [...state.openedFiles, file],
    }));
  },

  closeFile: (path) => {
    const norm = normalizePath(path);
    const { openedFiles, selectedFilePath } = get();
    const remaining = openedFiles.filter((f) => normalizePath(f.path) !== norm);
    let nextSelected: string | null = selectedFilePath;

    if (selectedFilePath && normalizePath(selectedFilePath) === norm) {
      nextSelected = remaining.length > 0 ? remaining[remaining.length - 1].path : null;
    }

    set({
      openedFiles: remaining,
      selectedFilePath: nextSelected,
    });
  },

  toggleFolder: (path) => {
    const norm = normalizePath(path);
    const curr = get().expandedPaths[norm] ?? false;
    set((state) => ({
      expandedPaths: {
        ...state.expandedPaths,
        [norm]: !curr,
      },
    }));
  },

  isExpanded: (path) => {
    const norm = normalizePath(path);
    return get().expandedPaths[norm] ?? false;
  },

  collapseAll: () => set({ expandedPaths: {} }),

  setFolderChildren: (path, children) => {
    const norm = normalizePath(path);
    const update = (entries: FileEntry[]): FileEntry[] =>
      entries.map((e) =>
        normalizePath(e.path) === norm
          ? { ...e, children }
          : { ...e, children: e.children ? update(e.children) : undefined }
      );
    set((state) => ({ rootFolders: update(state.rootFolders) }));
  },
}));
