import { create } from 'zustand';
import { ReconstructionModel } from '../types/model';
import { MODEL_MANIFESTS } from '../services/model.service';
import {
  checkRuntimeInstalled,
  getModelInstallStatus,
  installModel,
  cancelModelInstallation,
  removeModel,
  ModelProgressEvent,
} from '../services/runtime.service';

export type InstallStep =
  | 'idle'
  | 'checking_runtime'
  | 'installing_deps'
  | 'downloading'
  | 'verifying'
  | 'done'
  | 'error';

export interface ModelInstallProgress {
  step: InstallStep;
  message: string;
  percent: number;
  downloadedStr?: string;
  downloadedBytes?: number;
  totalBytes?: number;
}

export interface ExtendedModel extends ReconstructionModel {
  installProgress: ModelInstallProgress;
  runtimeInstalled: boolean;
  envInstalled: boolean;
  weightsInstalled: boolean;
  installError: string | null;
  isAvailable: boolean;
}

function manifestToModel(m: typeof MODEL_MANIFESTS[0]): ExtendedModel {
  const isV2 = m.id === 'depth-anything-v2' || m.id === 'depth-v2';
  return {
    id: m.id,
    name: m.name,
    displayName: m.displayName,
    tagline: m.tagline,
    selectedVariant: m.availableVariants[m.availableVariants.length - 1],
    availableVariants: m.availableVariants as any,
    sizeDisplay: m.sizeDisplay,
    sizeBytes: m.expectedSizeBytes,
    isInstalled: false,
    isDownloading: false,
    downloadProgress: 0,
    accuracy: m.accuracy,
    architecture: m.architecture,
    description: m.description,
    recommendedHardware: m.recommendedHardware,
    supportsNormals: m.supportsNormals,
    installProgress: { step: 'idle', message: '', percent: 0 },
    runtimeInstalled: false,
    envInstalled: false,
    weightsInstalled: false,
    installError: null,
    isAvailable: isV2,
  };
}

interface ModelState {
  models: ExtendedModel[];
  selectedModelId: string;
  globalRuntimeInstalled: boolean;

  selectModel: (id: string) => void;
  downloadModel: (id: string) => Promise<void>;
  cancelInstall: (id: string) => Promise<void>;
  deleteModel: (id: string) => Promise<void>;
  refreshInstallStatus: (id: string) => Promise<void>;
  refreshAllStatus: () => Promise<void>;
}

export const useModelStore = create<ModelState>((set, get) => ({
  models: MODEL_MANIFESTS.map(manifestToModel),
  selectedModelId: 'depth-anything-v2',
  globalRuntimeInstalled: false,

  selectModel: (id) => set({ selectedModelId: id }),

  refreshInstallStatus: async (id) => {
    const status = await getModelInstallStatus(id);
    if (!status) return;
    const isInstalled = status.isInstalled ?? (status.weightsInstalled && status.envInstalled);
    set((state) => ({
      globalRuntimeInstalled: status.runtimeInstalled,
      models: state.models.map((m) =>
        m.id === id
          ? {
              ...m,
              runtimeInstalled: status.runtimeInstalled,
              envInstalled: status.envInstalled,
              weightsInstalled: status.weightsInstalled,
              isInstalled,
              isDownloading: isInstalled ? false : (status.isDownloading ?? m.isDownloading),
              downloadProgress: isInstalled ? 100 : m.downloadProgress,
              installProgress: isInstalled
                ? { step: 'done', message: 'Ready', percent: 100 }
                : m.installProgress,
            }
          : m
      ),
    }));
  },

  refreshAllStatus: async () => {
    const runtimeInstalled = await checkRuntimeInstalled();
    set({ globalRuntimeInstalled: runtimeInstalled });
    for (const m of get().models) {
      await get().refreshInstallStatus(m.id);
    }
  },

  downloadModel: async (id) => {
    const model = get().models.find((m) => m.id === id);
    if (!model || model.isDownloading || !model.isAvailable) return;

    const setProgress = (
      step: InstallStep,
      message: string,
      percent: number,
      error?: string,
      downloadedStr?: string,
      downloadedBytes?: number,
      totalBytes?: number
    ) => {
      set((state) => ({
        models: state.models.map((m) =>
          m.id === id
            ? {
                ...m,
                isDownloading: step !== 'done' && step !== 'error' && step !== 'idle',
                downloadProgress: percent,
                downloadedStr: downloadedStr,
                installProgress: {
                  step,
                  message,
                  percent,
                  downloadedStr,
                  downloadedBytes,
                  totalBytes,
                },
                installError: error ?? null,
                isInstalled: step === 'done',
              }
            : m
        ),
      }));
    };

    setProgress('downloading', 'Starting download pipeline...', 1);

    const result = await installModel(id, (evt: ModelProgressEvent) => {
      const stage = (evt.stage || 'downloading') as InstallStep;
      setProgress(
        stage,
        evt.message || 'Installing...',
        Math.max(1, evt.percent),
        undefined,
        evt.downloadedStr,
        evt.downloadedBytes,
        evt.totalBytes
      );
    });

    if (!result.success) {
      setProgress('error', result.message, 0, result.message);
      return;
    }

    setProgress('done', 'Depth Anything V2 ready!', 100);
    set((state) => ({
      models: state.models.map((m) =>
        m.id === id
          ? {
              ...m,
              isInstalled: true,
              weightsInstalled: true,
              envInstalled: true,
              runtimeInstalled: true,
              isDownloading: false,
              installError: null,
            }
          : m
      ),
    }));
  },

  cancelInstall: async (id) => {
    await cancelModelInstallation(id);
    set((state) => ({
      models: state.models.map((m) =>
        m.id === id
          ? {
              ...m,
              isDownloading: false,
              downloadProgress: 0,
              installProgress: { step: 'idle', message: 'Cancelled', percent: 0 },
            }
          : m
      ),
    }));
  },

  deleteModel: async (id) => {
    await removeModel(id);
    set((state) => ({
      models: state.models.map((m) =>
        m.id === id
          ? {
              ...m,
              isInstalled: false,
              weightsInstalled: false,
              downloadProgress: 0,
              installProgress: { step: 'idle', message: '', percent: 0 },
            }
          : m
      ),
    }));
  },
}));
