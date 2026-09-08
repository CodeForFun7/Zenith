import { create } from 'zustand';
import { ReconstructionModel, ModelVariant } from '../types/model';
import { INITIAL_MODELS, downloadModelFromHub } from '../services/model.service';

interface ModelState {
  models: ReconstructionModel[];
  selectedModelId: string;

  // Actions
  selectModel: (id: string) => void;
  selectVariant: (modelId: string, variant: ModelVariant) => void;
  downloadModel: (id: string) => Promise<void>;
  deleteModel: (id: string) => void;
}

export const useModelStore = create<ModelState>((set, get) => ({
  models: INITIAL_MODELS,
  selectedModelId: 'depth-anything-v3',

  selectModel: (id) => {
    set({ selectedModelId: id });
  },

  selectVariant: (modelId, variant) => {
    set((state) => ({
      models: state.models.map((m) =>
        m.id === modelId ? { ...m, selectedVariant: variant } : m
      ),
    }));
  },

  downloadModel: async (id) => {
    const model = get().models.find((m) => m.id === id);
    if (!model || model.isInstalled || model.isDownloading) return;

    // Mark as downloading
    set((state) => ({
      models: state.models.map((m) =>
        m.id === id ? { ...m, isDownloading: true, downloadProgress: 0 } : m
      ),
    }));

    const result = await downloadModelFromHub(id, (progress) => {
      set((state) => ({
        models: state.models.map((m) =>
          m.id === id ? { ...m, downloadProgress: progress } : m
        ),
      }));
    });

    if (result.success) {
      set((state) => ({
        models: state.models.map((m) =>
          m.id === id
            ? { ...m, isInstalled: true, isDownloading: false, downloadProgress: 100 }
            : m
        ),
      }));
    } else {
      // Reset download state on failure
      set((state) => ({
        models: state.models.map((m) =>
          m.id === id
            ? { ...m, isDownloading: false, downloadProgress: 0 }
            : m
        ),
      }));
      console.error('[ModelStore] Download failed:', result.message);
    }
  },

  deleteModel: (id) => {
    set((state) => ({
      models: state.models.map((m) =>
        m.id === id ? { ...m, isInstalled: false, downloadProgress: 0 } : m
      ),
    }));
  },
}));
