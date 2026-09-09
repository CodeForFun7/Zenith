export interface ModelManifest {
  id: string;
  displayName: string;
  tagline: string;
  version: 'v2' | 'v3';
  pythonVersion: '3.12';
  /** HuggingFace repo ID for downloading via huggingface_hub */
  huggingfaceRepo: string;
  /** Direct URL for model weight file (if applicable) */
  modelDownloadUrl?: string;
  expectedSizeBytes: number;
  sizeDisplay: string;
  sha256?: string;
  description: string;
  recommendedHardware: string;
  requirementsFile: 'requirements_v2.txt' | 'requirements_v3.txt';
  availableVariants: string[];
  supportsNormals: boolean;
  accuracy: 'high' | 'ultra';
}

export const MODEL_MANIFESTS: ModelManifest[] = [
  {
    id: 'depth-anything-v2',
    displayName: 'Depth Anything V2',
    tagline: 'High Robustness Generalist Depth',
    version: 'v2',
    pythonVersion: '3.12',
    huggingfaceRepo: 'depth-anything/Depth-Anything-V2-Large',
    expectedSizeBytes: 1_500_000_000, // ~1.5 GB
    sizeDisplay: '1.5 GB',
    description:
      'Fast, highly stable depth estimation model capable of high-throughput batch satellite imagery processing with minimal artifacts.',
    recommendedHardware: 'CUDA 6GB VRAM or Apple Silicon',
    requirementsFile: 'requirements_v2.txt',
    availableVariants: ['small', 'base', 'large'],
    supportsNormals: false,
    accuracy: 'high',
  },
  {
    id: 'depth-anything-v3',
    displayName: 'Depth Anything V3',
    tagline: 'SOTA Foundation Monocular Depth',
    version: 'v3',
    pythonVersion: '3.12',
    huggingfaceRepo: 'depth-anything/Depth-Anything-V3-Large',
    expectedSizeBytes: 1_800_000_000, // ~1.8 GB
    sizeDisplay: '1.8 GB',
    description:
      'Next-generation ViT foundation model optimized for complex aerial topography, dense ridge lines, and zero-shot depth boundary precision.',
    recommendedHardware: 'NVIDIA RTX 3060+ (8GB+ VRAM)',
    requirementsFile: 'requirements_v3.txt',
    availableVariants: ['small', 'large'],
    supportsNormals: true,
    accuracy: 'ultra',
  },
];

export function getManifest(id: string): ModelManifest | undefined {
  return MODEL_MANIFESTS.find((m) => m.id === id);
}
