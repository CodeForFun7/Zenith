import { ModelVariant } from '../types/model';

export const MODEL_MANIFESTS = [
  {
    id: 'depth-anything-v2',
    name: 'depth-anything-v2',
    displayName: 'Depth Anything V2',
    tagline: 'High Robustness Foundation Monocular Depth (ViT-G 1.3B)',
    selectedVariant: 'vitg' as ModelVariant,
    availableVariants: ['vitg'] as ModelVariant[],
    sizeDisplay: '5.03 GB',
    expectedSizeBytes: 5032597180,
    accuracy: 'ultra' as const,
    architecture: 'vit' as const,
    description:
      'Official Depth Anything V2 ViT-G (Giant) 1.3B checkpoint. Produces metric depth maps, 3D point cloud GLB, and Gaussian splat PLY from any single input image.',
    recommendedHardware: 'NVIDIA RTX 3060+ (8 GB+ VRAM) or Apple Silicon / CPU fallback',
    supportsNormals: false,
    huggingfaceRepo:
      'https://huggingface.co/Nap/depth_anything_v2_vitg/resolve/main/depth_anything_v2_vitg_fp32.safetensors',
    sha256: 'fe4a9216b261e676f549609f2f2316faabb0ea6a516073f1f22b5afdcf91d515',
  },
  {
    id: 'depth-anything-v3',
    name: 'depth-anything-v3',
    displayName: 'Depth Anything V3',
    tagline: 'Coming soon — SOTA Foundation Monocular Depth',
    selectedVariant: 'large' as ModelVariant,
    availableVariants: ['small', 'large'] as ModelVariant[],
    sizeDisplay: '1.8 GB',
    expectedSizeBytes: 1.8 * 1024 * 1024 * 1024,
    accuracy: 'ultra' as const,
    architecture: 'vit' as const,
    description:
      'Coming soon. Next-generation ViT foundation model optimized for complex aerial topography, dense ridge lines, and zero-shot depth boundary precision.',
    recommendedHardware: 'NVIDIA RTX 3060+ (8GB+ VRAM)',
    supportsNormals: true,
    huggingfaceRepo: 'LiheYoung/depth-anything-v3',
    sha256: 'placeholder-sha256-v3',
  },
  {
    id: 'depth-anything-finetuned',
    name: 'depth-anything-finetuned',
    displayName: 'Depth Anything Fine-Tuned',
    tagline: 'Coming soon — Geospatial & Aerial Orthophotos',
    selectedVariant: 'large' as ModelVariant,
    availableVariants: ['base', 'large'] as ModelVariant[],
    sizeDisplay: '2.1 GB',
    expectedSizeBytes: 2.1 * 1024 * 1024 * 1024,
    accuracy: 'ultra' as const,
    architecture: 'vit' as const,
    description:
      'Coming soon. Specialized checkpoint fine-tuned on multispectral satellite imagery, European Space Agency Copernicus tiles, and USGS LiDAR elevation datasets.',
    recommendedHardware: 'NVIDIA RTX 4070+ (12GB VRAM)',
    supportsNormals: true,
    huggingfaceRepo: 'zenith-ai/depth-anything-finetuned',
    sha256: 'placeholder-sha256-ft',
  },
];
