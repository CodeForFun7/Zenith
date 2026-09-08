import { ReconstructionModel } from '../types/model';
import { callTauriCommand } from './tauri.service';

export const INITIAL_MODELS: ReconstructionModel[] = [
  {
    id: 'depth-anything-v3',
    name: 'depth-anything-v3',
    displayName: 'Depth Anything V3',
    tagline: 'SOTA Foundation Monocular Depth',
    selectedVariant: 'large',
    availableVariants: ['small', 'large'],
    sizeDisplay: '1.8 GB',
    sizeBytes: 1.8 * 1024 * 1024 * 1024,
    isInstalled: false,
    accuracy: 'ultra',
    architecture: 'vit',
    description:
      'Next-generation ViT foundation model optimized for complex aerial topography, dense ridge lines, and zero-shot depth boundary precision.',
    recommendedHardware: 'NVIDIA RTX 3060+ (8GB+ VRAM)',
    supportsNormals: true,
  },
  {
    id: 'depth-anything-v2',
    name: 'depth-anything-v2',
    displayName: 'Depth Anything V2',
    tagline: 'High Robustness Generalist Depth',
    selectedVariant: 'large',
    availableVariants: ['small', 'base', 'large'],
    sizeDisplay: '1.5 GB',
    sizeBytes: 1.5 * 1024 * 1024 * 1024,
    isInstalled: false,
    accuracy: 'high',
    architecture: 'vit',
    description:
      'Fast, highly stable depth estimation model capable of high-throughput batch satellite imagery processing with minimal artifacts.',
    recommendedHardware: 'CUDA 6GB VRAM or Apple Silicon',
    supportsNormals: false,
  },
  {
    id: 'depth-anything-finetuned',
    name: 'depth-anything-finetuned',
    displayName: 'Depth Anything Fine-Tuned',
    tagline: 'Fine-tuned on Geospatial & Aerial Orthophotos',
    selectedVariant: 'large',
    availableVariants: ['base', 'large'],
    sizeDisplay: '2.1 GB',
    sizeBytes: 2.1 * 1024 * 1024 * 1024,
    isInstalled: false,
    accuracy: 'ultra',
    architecture: 'vit',
    description:
      'Specialized checkpoint fine-tuned on multispectral satellite imagery, European Space Agency Copernicus tiles, and USGS LiDAR elevation datasets.',
    recommendedHardware: 'NVIDIA RTX 4070+ (12GB VRAM)',
    supportsNormals: true,
  },
];

interface DownloadResult {
  success: boolean;
  message: string;
}

/**
 * Invokes the native Tauri `download_model` command which calls
 * `huggingface-cli download <repo>` in a subprocess.
 *
 * Progress is simulated on the JS side while the blocking download runs.
 * When the command returns, we mark the model installed (or show an error).
 */
export async function downloadModelFromHub(
  modelId: string,
  onProgress: (progress: number) => void
): Promise<{ success: boolean; message: string }> {
  // Start a fake-progress ticker so the UI shows movement while the
  // blocking Rust command runs in the background thread.
  let simulatedProgress = 0;
  const ticker = setInterval(() => {
    simulatedProgress = Math.min(92, simulatedProgress + Math.random() * 5 + 2);
    onProgress(Math.round(simulatedProgress));
  }, 600);

  try {
    const result = await callTauriCommand<DownloadResult>('download_model', { modelId });
    clearInterval(ticker);
    onProgress(100);

    if (result?.success) {
      return { success: true, message: result.message };
    } else {
      return {
        success: false,
        message: result?.message ?? 'Download failed. Ensure huggingface-cli is installed.',
      };
    }
  } catch (err: any) {
    clearInterval(ticker);
    return {
      success: false,
      message: `Download error: ${err?.message ?? String(err)}`,
    };
  }
}
