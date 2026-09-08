import { create } from 'zustand';
import { GenerationParams, GenerationResult, PipelineStage } from '../types/generation';
import { runGenerationPipeline } from '../services/generation.service';
import { useImageStore } from './image.store';
import { useModelStore } from './model.store';

interface GenerationState {
  status: PipelineStage;
  currentStageLabel: string;
  progress: number;
  result: GenerationResult | null;
  params: GenerationParams;
  error: string | null;

  // Actions
  setParams: (partial: Partial<GenerationParams>) => void;
  startGeneration: () => Promise<void>;
  cancelGeneration: () => void;
  resetResult: () => void;
}

export const useGenerationStore = create<GenerationState>((set, get) => ({
  status: 'idle',
  currentStageLabel: 'Ready',
  progress: 0,
  result: null,
  error: null,
  params: {
    modelId: 'depth-anything-v3',
    variant: 'large',
    resolution: 2048,
    meshDensity: 'high',
    elevationScale: 2.5,
    smoothness: 0.5,
    generatePointCloud: true,
    generateGaussianSplats: true,
  },

  setParams: (partial) => {
    set((state) => ({ params: { ...state.params, ...partial } }));
  },

  startGeneration: async () => {
    const { images, selectedImageId } = useImageStore.getState();
    const activeImage = images.find((i) => i.id === selectedImageId) || images[0];

    if (!activeImage) {
      set({ error: 'Please import or select a satellite image before generating.' });
      return;
    }

    const { selectedModelId, models } = useModelStore.getState();
    const model = models.find((m) => m.id === selectedModelId);

    if (model && !model.isInstalled) {
      set({ error: `Model "${model.displayName}" is not installed yet. Please download it first.` });
      return;
    }

    set({
      status: 'initializing',
      currentStageLabel: 'Preparing pipeline...',
      progress: 5,
      error: null,
    });

    try {
      const currentParams = {
        ...get().params,
        modelId: selectedModelId,
        variant: model?.selectedVariant || 'large',
      };

      const result = await runGenerationPipeline(
        activeImage,
        currentParams,
        (stage, label, progress) => {
          set({
            status: stage,
            currentStageLabel: label,
            progress,
          });
        }
      );

      set({
        status: 'completed',
        currentStageLabel: 'Reconstruction Complete',
        progress: 100,
        result,
      });
    } catch (err: any) {
      set({
        status: 'failed',
        currentStageLabel: 'Generation Failed',
        error: err?.message || 'An error occurred during reconstruction.',
      });
    }
  },

  cancelGeneration: () => {
    set({
      status: 'idle',
      currentStageLabel: 'Cancelled',
      progress: 0,
    });
  },

  resetResult: () => {
    set({
      status: 'idle',
      currentStageLabel: 'Ready',
      progress: 0,
      result: null,
      error: null,
    });
  },
}));
