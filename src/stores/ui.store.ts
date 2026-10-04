import { create } from 'zustand';

export type SidebarTool = 'generate' | 'batch' | 'model_manager' | 'export' | 'settings';

export interface ToastMessage {
  id: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
}

export interface BatchJob {
  id: string;
  imageId: string;
  imageName: string;
  status: 'pending' | 'processing' | 'completed' | 'error';
  progress: number;
}

interface UiState {
  activeTool: SidebarTool;
  isBatchQueueOpen: boolean;
  batchJobs: BatchJob[];
  isExportModalOpen: boolean;
  isModelManagerModalOpen: boolean;
  isSettingsModalOpen: boolean;
  isShortcutsModalOpen: boolean;
  isNavigationGuideOpen: boolean;
  isAboutModalOpen: boolean;
  toasts: ToastMessage[];

  workspace: 'generator' | 'renderer';
  splitOrientation: 'horizontal' | 'vertical';
  imagePreviewMode: 'split' | 'original' | 'depth';
  isImagePreviewFullscreen: boolean;

  // Actions
  setActiveTool: (tool: SidebarTool) => void;
  toggleBatchQueue: () => void;
  setBatchQueueOpen: (open: boolean) => void;
  addBatchJobs: (images: Array<{ id: string; name: string }>) => void;
  clearCompletedBatchJobs: () => void;
  runBatchQueue: () => Promise<void>;
  setExportModalOpen: (open: boolean) => void;
  setModelManagerModalOpen: (open: boolean) => void;
  setSettingsModalOpen: (open: boolean) => void;
  setShortcutsModalOpen: (open: boolean) => void;
  setNavigationGuideOpen: (open: boolean) => void;
  setAboutModalOpen: (open: boolean) => void;
  addToast: (message: string, type?: 'info' | 'success' | 'warning' | 'error') => void;
  removeToast: (id: string) => void;

  setWorkspace: (w: 'generator' | 'renderer') => void;
  setSplitOrientation: (o: 'horizontal' | 'vertical') => void;
  setImagePreviewMode: (m: 'split' | 'original' | 'depth') => void;
  toggleImagePreviewFullscreen: () => void;
  setImagePreviewFullscreen: (fullscreen: boolean) => void;
}

export const useUiStore = create<UiState>((set, get) => ({
  activeTool: 'generate',
  isBatchQueueOpen: false,
  batchJobs: [],
  isExportModalOpen: false,
  isModelManagerModalOpen: false,
  isSettingsModalOpen: false,
  isShortcutsModalOpen: false,
  isNavigationGuideOpen: false,
  isAboutModalOpen: false,
  toasts: [],

  workspace: 'generator',
  splitOrientation: 'horizontal',
  imagePreviewMode: 'split',
  isImagePreviewFullscreen: false,

  toggleImagePreviewFullscreen: () =>
    set((state) => ({ isImagePreviewFullscreen: !state.isImagePreviewFullscreen })),
  setImagePreviewFullscreen: (fullscreen) => set({ isImagePreviewFullscreen: fullscreen }),

  setActiveTool: (tool) => {
    if (tool === 'model_manager') {
      set({ isModelManagerModalOpen: true });
    } else if (tool === 'export') {
      set({ isExportModalOpen: true });
    } else if (tool === 'settings') {
      set({ isSettingsModalOpen: true });
    } else if (tool === 'batch') {
      set((state) => ({ isBatchQueueOpen: !state.isBatchQueueOpen }));
    }
    set({ activeTool: tool });
  },

  toggleBatchQueue: () => {
    set((state) => ({ isBatchQueueOpen: !state.isBatchQueueOpen }));
  },

  setBatchQueueOpen: (open) => {
    set({ isBatchQueueOpen: open });
  },

  addBatchJobs: (images) => {
    const newJobs: BatchJob[] = images.map((img) => ({
      id: `job-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      imageId: img.id,
      imageName: img.name,
      status: 'pending',
      progress: 0,
    }));
    set((state) => ({ batchJobs: [...state.batchJobs, ...newJobs] }));
    get().addToast(`Added ${images.length} images to batch queue`, 'info');
  },

  clearCompletedBatchJobs: () => {
    set((state) => ({
      batchJobs: state.batchJobs.filter((j) => j.status !== 'completed'),
    }));
  },

  runBatchQueue: async () => {
    const { batchJobs } = get();
    const pendingJobs = batchJobs.filter((j) => j.status === 'pending');
    if (pendingJobs.length === 0) {
      get().addToast('No pending jobs in queue', 'warning');
      return;
    }

    get().addToast(`Processing ${pendingJobs.length} batch jobs...`, 'info');

    for (const job of pendingJobs) {
      set((state) => ({
        batchJobs: state.batchJobs.map((j) =>
          j.id === job.id ? { ...j, status: 'processing', progress: 10 } : j
        ),
      }));

      for (let p = 20; p <= 100; p += 25) {
        await new Promise((r) => setTimeout(r, 200));
        set((state) => ({
          batchJobs: state.batchJobs.map((j) =>
            j.id === job.id ? { ...j, progress: p } : j
          ),
        }));
      }

      set((state) => ({
        batchJobs: state.batchJobs.map((j) =>
          j.id === job.id ? { ...j, status: 'completed', progress: 100 } : j
        ),
      }));
    }

    get().addToast('All batch reconstruction jobs finished', 'success');
  },

  setExportModalOpen: (open) => set({ isExportModalOpen: open }),
  setModelManagerModalOpen: (open) => set({ isModelManagerModalOpen: open }),
  setSettingsModalOpen: (open) => set({ isSettingsModalOpen: open }),
  setShortcutsModalOpen: (open) => set({ isShortcutsModalOpen: open }),
  setNavigationGuideOpen: (open) => set({ isNavigationGuideOpen: open }),
  setAboutModalOpen: (open) => set({ isAboutModalOpen: open }),

  addToast: (message, type = 'info') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`;
    set((state) => ({ toasts: [...state.toasts, { id, message, type }] }));
    setTimeout(() => {
      get().removeToast(id);
    }, 4000);
  },

  removeToast: (id) => {
    set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
  },

  setWorkspace: (w) => set({ workspace: w }),
  setSplitOrientation: (o) => set({ splitOrientation: o }),
  setImagePreviewMode: (m) => set({ imagePreviewMode: m }),
}));
