export type ModelVariant = 'small' | 'base' | 'large' | 'huge' | 'vitg';


export interface ReconstructionModel {
  id: string;
  name: string;
  displayName: string;
  tagline: string;
  selectedVariant: ModelVariant;
  availableVariants: ModelVariant[];
  sizeDisplay: string;
  sizeBytes: number;
  isInstalled: boolean;
  isDownloading?: boolean;
  downloadProgress?: number; // 0 - 100
  downloadedStr?: string;
  accuracy: 'standard' | 'high' | 'ultra';
  architecture: 'vit' | 'cnn' | 'hybrid' | 'diffusion';
  description: string;
  recommendedHardware: string;
  supportsNormals?: boolean;
  isAvailable?: boolean;
}
