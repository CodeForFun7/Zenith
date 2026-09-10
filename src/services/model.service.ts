import { ModelVariant } from '../types/model';

export const MODEL_MANIFESTS = [
  {
    id: 'depth-anything-v2',
    name: 'depth-anything-v2',
    displayName: 'Depth Anything V2 Giant / ViT-G',
    tagline: 'Official ViT-G checkpoint — state-of-the-art monocular depth',
    selectedVariant: 'vitg' as ModelVariant,
    availableVariants: ['vitg'] as ModelVariant[],
    sizeDisplay: '~2.6 GB',
    expectedSizeBytes: 2.6 * 1024 * 1024 * 1024,
    accuracy: 'ultra' as const,
    architecture: 'vit' as const,
    description:
      'Official Depth Anything V2 ViT-G (Giant) checkpoint. Produces high-quality metric depth maps from any input image. Requires a CUDA-capable GPU for practical inference speed.',
    recommendedHardware: 'NVIDIA RTX 3080+ (10 GB+ VRAM) or Apple Silicon M2 Pro+',
    supportsNormals: false,
    // Direct download URL for depth_anything_v2_vitg.pth
    huggingfaceRepo:
      'https://huggingface.co/likeabruh/depth_anything_v2_vitg/resolve/main/depth_anything_v2_vitg.pth',
    sha256: '',
  },
  {
    id: 'depth-anything-v3',
    name: 'depth-anything-v3',
    displayName: 'Depth Anything V3',
    tagline: 'SOTA Foundation Monocular Depth',
    selectedVariant: 'large' as ModelVariant,
    availableVariants: ['small', 'large'] as ModelVariant[],
    sizeDisplay: '1.8 GB',
    expectedSizeBytes: 1.8 * 1024 * 1024 * 1024,
    accuracy: 'ultra' as const,
    architecture: 'vit' as const,
    description:
      'Next-generation ViT foundation model optimized for complex aerial topography, dense ridge lines, and zero-shot depth boundary precision.',
    recommendedHardware: 'NVIDIA RTX 3060+ (8GB+ VRAM)',
    supportsNormals: true,
    huggingfaceRepo: 'LiheYoung/depth-anything-v3',
    sha256: 'placeholder-sha256-v3',
  },
  {
    id: 'depth-anything-finetuned',
    name: 'depth-anything-finetuned',
    displayName: 'Depth Anything Fine-Tuned',
    tagline: 'Fine-tuned on Geospatial & Aerial Orthophotos',
    selectedVariant: 'large' as ModelVariant,
    availableVariants: ['base', 'large'] as ModelVariant[],
    sizeDisplay: '2.1 GB',
    expectedSizeBytes: 2.1 * 1024 * 1024 * 1024,
    accuracy: 'ultra' as const,
    architecture: 'vit' as const,
    description:
      'Specialized checkpoint fine-tuned on multispectral satellite imagery, European Space Agency Copernicus tiles, and USGS LiDAR elevation datasets.',
    recommendedHardware: 'NVIDIA RTX 4070+ (12GB VRAM)',
    supportsNormals: true,
    huggingfaceRepo: 'zenith-ai/depth-anything-finetuned',
    sha256: 'placeholder-sha256-ft',
  },
];
