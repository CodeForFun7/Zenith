import { create } from 'zustand';
import { ReconstructionModel } from '../types/model';
import { MODEL_MANIFESTS } from '../services/model.service';
import {
  checkRuntimeInstalled,
  installRuntime,
  installModelEnv,
  downloadModelWeights,
  getModelInstallStatus,
  RuntimeProgressEvent,
  ModelProgressEvent,
} from '../services/runtime.service';

export type InstallStep = 'idle' | 'installing_runtime' | 'creating_env' | 'downloading_weights' | 'done' | 'error';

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
}

function manifestToModel(m: typeof MODEL_MANIFESTS[0]): ExtendedModel {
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
  };
}

interface ModelState {
  models: ExtendedModel[];
  selectedModelId: string;
  globalRuntimeInstalled: boolean;

  selectModel: (id: string) => void;
  downloadModel: (id: string) => Promise<void>;
  cancelInstall: (id: string) => void;
  deleteModel: (id: string) => void;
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
    set((state) => ({
      globalRuntimeInstalled: status.runtimeInstalled,
      models: state.models.map((m) =>
        m.id === id
          ? {
              ...m,
              runtimeInstalled: status.runtimeInstalled,
              envInstalled: status.envInstalled,
              weightsInstalled: status.weightsInstalled,
              isInstalled: status.weightsInstalled && status.envInstalled,
            }
          : m
      ),
    }));
  },

  refreshAllStatus: async () => {
    for (const m of get().models) {
      await get().refreshInstallStatus(m.id);
    }
  },

  downloadModel: async (id) => {
    const model = get().models.find((m) => m.id === id);
    if (!model || model.isDownloading) return;

    const manifest = MODEL_MANIFESTS.find((m) => m.id === id);
    if (!manifest) return;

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

    // Step 1: Ensure Python runtime is installed
    const runtimeInstalled = await checkRuntimeInstalled();
    if (!runtimeInstalled) {
      setProgress('installing_runtime', 'Installing Python 3.12 runtime…', 0);
      const result = await installRuntime((evt: RuntimeProgressEvent) => {
        setProgress('installing_runtime', evt.message, evt.percent);
      });
      if (!result.success) {
        setProgress('error', result.message, 0, result.message);
        return;
      }
    }
    set({ globalRuntimeInstalled: true });

    // Step 2: Create model virtualenv
    setProgress('creating_env', 'Creating model environment…', 5);
    const envResult = await installModelEnv(id, (evt: ModelProgressEvent) => {
      setProgress('creating_env', evt.message, Math.round(evt.percent * 0.4));
    });
    if (!envResult.success) {
      setProgress('error', envResult.message, 0, envResult.message);
      return;
    }

    // Step 3: Download model weights
    setProgress('downloading_weights', 'Connecting to download server…', 1);
    const weightsResult = await downloadModelWeights(
      id,
      manifest.huggingfaceRepo,
      (evt: ModelProgressEvent) => {
        setProgress(
          'downloading_weights',
          evt.message || 'Downloading…',
          Math.max(1, evt.percent),
          undefined,
          evt.downloadedStr,
          evt.downloadedBytes,
          evt.totalBytes
        );
      },
      manifest.sha256
    );

    if (!weightsResult.success) {
      setProgress('error', weightsResult.message, 0, weightsResult.message);
      return;
    }


    setProgress('done', 'Model ready!', 100);
    set((state) => ({
      models: state.models.map((m) =>
        m.id === id
          ? { ...m, isInstalled: true, weightsInstalled: true, envInstalled: true, runtimeInstalled: true }
          : m
      ),
    }));
  },

  cancelInstall: (id) => {
    set((state) => ({
      models: state.models.map((m) =>
        m.id === id
          ? { ...m, isDownloading: false, downloadProgress: 0, installProgress: { step: 'idle', message: '', percent: 0 } }
          : m
      ),
    }));
  },

  deleteModel: (id) => {
    set((state) => ({
      models: state.models.map((m) =>
        m.id === id
          ? { ...m, isInstalled: false, weightsInstalled: false, downloadProgress: 0, installProgress: { step: 'idle', message: '', percent: 0 } }
          : m
      ),
    }));
  },
}));
