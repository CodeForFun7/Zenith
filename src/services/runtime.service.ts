import { callTauriCommand, isTauri } from './tauri.service';
import { listen } from '@tauri-apps/api/event';

export interface RuntimeInfo {
  isInstalled: boolean;
  pythonPath: string;
  version: string;
  zenithDataDir: string;
}

export interface RuntimeProgressEvent {
  stage: string;
  message: string;
  percent: number;
}

export interface ModelProgressEvent {
  modelId: string;
  model_id?: string;
  stage: string;
  message: string;
  percent: number;
  downloadedBytes?: number;
  totalBytes?: number;
  downloadedStr?: string;
}


export interface InferenceProgressEvent {
  step: string;
  message: string;
  percent: number;
}

export interface ModelInstallStatus {
  modelId: string;
  runtimeInstalled: boolean;
  envInstalled: boolean;
  weightsInstalled: boolean;
  isInstalled?: boolean;
  isDownloading?: boolean;
  status?: string;
  errorMessage?: string | null;
}

// ---- Runtime ----

export async function checkRuntimeInstalled(): Promise<boolean> {
  if (!isTauri()) return false;
  return (await callTauriCommand<boolean>('check_runtime_installed')) ?? false;
}

export async function getRuntimeInfo(): Promise<RuntimeInfo | null> {
  if (!isTauri()) return null;
  const raw = await callTauriCommand<any>('get_runtime_info');
  if (!raw) return null;
  return {
    isInstalled: raw.is_installed,
    pythonPath: raw.python_path,
    version: raw.version,
    zenithDataDir: raw.zenith_data_dir,
  };
}

export async function installRuntime(
  onProgress: (event: RuntimeProgressEvent) => void
): Promise<{ success: boolean; message: string }> {
  if (!isTauri()) return { success: false, message: 'Not running in Tauri' };

  let unlisten: (() => void) | null = null;
  try {
    unlisten = await listen<RuntimeProgressEvent>('zenith://runtime-progress', (event) => {
      onProgress(event.payload);
    });

    const result = await callTauriCommand<string>('install_runtime');
    return { success: true, message: result ?? 'Runtime installed.' };
  } catch (err: any) {
    return { success: false, message: err?.message ?? String(err) };
  } finally {
    if (unlisten) unlisten();
  }
}

// ---- Model Environment ----

export async function getModelInstallStatus(modelId: string): Promise<ModelInstallStatus | null> {
  if (!isTauri()) return null;
  const raw = await callTauriCommand<any>('get_model_status', { modelId });
  if (!raw) return null;
  return {
    modelId: raw.model_id,
    runtimeInstalled: raw.runtime_installed,
    envInstalled: raw.env_installed,
    weightsInstalled: raw.weights_installed,
    isInstalled: raw.is_installed,
    isDownloading: raw.is_downloading,
    status: raw.status,
    errorMessage: raw.error_message,
  };
}

export async function installModelEnv(
  modelId: string,
  onProgress: (event: ModelProgressEvent) => void
): Promise<{ success: boolean; message: string }> {
  if (!isTauri()) return { success: false, message: 'Not running in Tauri' };

  let unlisten: (() => void) | null = null;
  try {
    unlisten = await listen<any>('zenith://model-progress', (event) => {
      const p = event.payload;
      const id = p?.modelId || p?.model_id;
      if (id === modelId) {
        onProgress({
          modelId: id,
          model_id: id,
          stage: p.stage || 'creating_env',
          message: p.message || '',
          percent: typeof p.percent === 'number' ? p.percent : 0,
          downloadedBytes: p.downloaded_bytes ?? p.downloadedBytes,
          totalBytes: p.total_bytes ?? p.totalBytes,
          downloadedStr: p.downloaded_str ?? p.downloadedStr,
        });
      }
    });
    const result = await callTauriCommand<string>('install_model_env', { modelId });
    return { success: true, message: result ?? 'Environment installed.' };
  } catch (err: any) {
    return { success: false, message: err?.message ?? String(err) };
  } finally {
    if (unlisten) unlisten();
  }
}

export async function downloadModelWeights(
  modelId: string,
  downloadUrl: string,
  onProgress: (event: ModelProgressEvent) => void,
  expectedSha256?: string
): Promise<{ success: boolean; message: string }> {
  if (!isTauri()) return { success: false, message: 'Not running in Tauri' };

  let unlisten: (() => void) | null = null;
  try {
    unlisten = await listen<any>('zenith://model-progress', (event) => {
      const p = event.payload;
      const id = p?.modelId || p?.model_id;
      if (id === modelId) {
        onProgress({
          modelId: id,
          model_id: id,
          stage: p.stage || 'downloading',
          message: p.message || '',
          percent: typeof p.percent === 'number' ? p.percent : 0,
          downloadedBytes: p.downloaded_bytes ?? p.downloadedBytes,
          totalBytes: p.total_bytes ?? p.totalBytes,
          downloadedStr: p.downloaded_str ?? p.downloadedStr,
        });
      }
    });
    const result = await callTauriCommand<string>('download_model_weights', {
      modelId,
      downloadUrl,
      expectedSha256: expectedSha256 ?? null,
    });
    return { success: true, message: result ?? 'Weights downloaded.' };
  } catch (err: any) {
    return { success: false, message: err?.message ?? String(err) };
  } finally {
    if (unlisten) unlisten();
  }
}


export async function installModel(
  modelId: string,
  onProgress: (event: ModelProgressEvent) => void
): Promise<{ success: boolean; message: string }> {
  if (!isTauri()) return { success: false, message: 'Not running in Tauri' };

  let unlisten: (() => void) | null = null;
  try {
    unlisten = await listen<any>('zenith://model-progress', (event) => {
      const p = event.payload;
      const id = p?.modelId || p?.model_id;
      if (id === modelId || id === 'depth-v2' || id === 'depth-anything-v2') {
        onProgress({
          modelId: id,
          model_id: id,
          stage: p.stage || 'installing',
          message: p.message || '',
          percent: typeof p.percent === 'number' ? p.percent : 0,
          downloadedBytes: p.downloaded_bytes ?? p.downloadedBytes,
          totalBytes: p.total_bytes ?? p.totalBytes,
          downloadedStr: p.downloaded_str ?? p.downloadedStr,
        });
      }
    });
    const result = await callTauriCommand<string>('install_model', { modelId });
    return { success: true, message: result ?? 'Model installed.' };
  } catch (err: any) {
    return { success: false, message: err?.message ?? String(err) };
  } finally {
    if (unlisten) unlisten();
  }
}

export async function cancelModelInstallation(modelId: string): Promise<void> {
  if (!isTauri()) return;
  await callTauriCommand('cancel_model_installation', { modelId });
}

export async function removeModel(modelId: string): Promise<void> {
  if (!isTauri()) return;
  await callTauriCommand('remove_model', { modelId });
}

// ---- Inference ----

export async function runInference(
  modelId: string,
  inputPath: string,
  outputPath: string,
  variant: string,
  onProgress: (event: InferenceProgressEvent) => void
): Promise<{ success: boolean; outputPath: string; error: string; durationSeconds: number }> {
  if (!isTauri()) return { success: false, outputPath: '', error: 'Not running in Tauri', durationSeconds: 0 };

  let unlistenProgress: (() => void) | null = null;
  try {
    unlistenProgress = await listen<InferenceProgressEvent>('zenith://inference-progress', (event) => {
      onProgress(event.payload);
    });
    const raw = await callTauriCommand<any>('run_inference', { modelId, inputPath, outputPath, variant });
    if (!raw) return { success: false, outputPath: '', error: 'No response from inference', durationSeconds: 0 };
    return {
      success: raw.success,
      outputPath: raw.output_path,
      error: raw.error,
      durationSeconds: raw.duration_seconds,
    };
  } catch (err: any) {
    return { success: false, outputPath: '', error: err?.message ?? String(err), durationSeconds: 0 };
  } finally {
    if (unlistenProgress) unlistenProgress();
  }
}

export async function cancelInference(): Promise<void> {
  await callTauriCommand('cancel_inference');
}

// ---- Export ----

export async function openSaveFolderDialog(): Promise<string | null> {
  if (!isTauri()) return null;
  return callTauriCommand<string | null>('open_save_folder_dialog');
}
