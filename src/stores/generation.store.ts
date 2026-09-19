import { create } from 'zustand';
import { GenerationParams, GenerationResult, PipelineStage } from '../types/generation';
import { runGenerationPipeline } from '../services/generation.service';
import { useImageStore } from './image.store';
import { useModelStore } from './model.store';
import { useViewerStore } from './viewer.store';
import { useUiStore } from './ui.store';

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
    modelId: 'depth-anything-v2',
    variant: 'vitg',
    resolution: 2048,
    meshDensity: 'high',
    elevationScale: 2.5,
    smoothness: 0.5,
    generatePointCloud: true,
    generateGaussianSplats: false,
  },

  setParams: (partial) => {
    set((state) => ({ params: { ...state.params, ...partial } }));
  },

  startGeneration: async () => {
    const { images, selectedImageId } = useImageStore.getState();
    const activeImage = images.find((i) => i.id === selectedImageId) || images[0];

    if (!activeImage) {
      set({ error: 'Please import or select an image before generating.' });
      return;
    }

    const { selectedModelId, models } = useModelStore.getState();
    const model = models.find((m) => m.id === selectedModelId);

    if (model && !model.isInstalled) {
      set({ error: `Model "${model.displayName}" is not installed. Please download it first.` });
      return;
    }

    set({
      status: 'initializing',
      currentStageLabel: 'Preparing pipeline...',
      progress: 3,
      error: null,
      result: null,
    });

    try {
      const currentParams = {
        ...get().params,
        modelId: selectedModelId,
        variant: model?.selectedVariant || 'vitg',
      };

      const result = await runGenerationPipeline(
        activeImage,
        currentParams,
        (stage, label, progress) => {
          set({ status: stage, currentStageLabel: label, progress });
        }
      );

      // Update the active image with real depth map and 3D paths so split window & viewer display them
      useImageStore.getState().updateImage(activeImage.id, {
        depthUrl: result.depthMapUrl || undefined,
        glbPath: result.glbPath || undefined,
        plyPath: result.plyPath || undefined,
        status: 'processed',
      });
      if (result.depthMapUrl) {
        useUiStore.getState().setImagePreviewMode('split');
      }

      // Display the result in the generation workspace only. The standalone renderer
      // owns its own file selection and must remain empty until the user opens a file.
      if (result.glbPath) {
        useViewerStore.getState().setLoadedFile(result.glbPath, 'glb');
      }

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
        error: err?.message || 'An error occurred during generation.',
      });
    }
  },

  cancelGeneration: () => {
    // Notify Tauri to cancel the running inference
    import('../services/tauri.service').then(({ callTauriCommand }) => {
      callTauriCommand('cancel_inference').catch(() => {});
    });
    set({
      status: 'idle',
      currentStageLabel: 'Cancelled',
      progress: 0,
    });
  },

  resetResult: () => {
    useViewerStore.getState().setLoadedFile(null, null);
    set({
      status: 'idle',
      currentStageLabel: 'Ready',
      progress: 0,
      result: null,
      error: null,
    });
  },
}));
