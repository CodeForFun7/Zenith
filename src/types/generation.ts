export type PipelineStage =
  | 'idle'
  | 'initializing'
  | 'loading_weights'
  | 'preprocessing_images'
  | 'estimating_depth'
  | 'generating_pointcloud'
  | 'generating_mesh'
  | 'generating_splats'
  | 'finalizing'
  | 'completed'
  | 'failed';

export interface StageProgress {
  stage: PipelineStage;
  label: string;
  progress: number; // 0 - 100
  detail?: string;
}

export interface GenerationParams {
  modelId: string;
  variant: string;
  resolution: 512 | 1024 | 2048 | 4096;
  meshDensity: 'low' | 'medium' | 'high' | 'ultra';
  elevationScale: number; // e.g. 1.0 to 10.0
  smoothness: number;
  generatePointCloud: boolean;
  generateGaussianSplats: boolean;
}

export interface GenerationResult {
  id: string;
  imageId: string;
  modelId: string;
  durationSeconds: number;
  timestamp: number;

  /** URL/path of the depth map PNG shown in the DepthMapViewer */
  depthMapUrl: string;

  /** Absolute filesystem path to depth.png */
  depthPngPath: string;

  /** Absolute filesystem path to terrain.ply */
  plyPath: string;

  /** Absolute filesystem path to terrain.glb */
  glbPath: string;

  /** Output directory containing all generated assets */
  outputDir: string;

  meshVertexCount: number;
  meshFaceCount: number;
  pointCount: number;
  splatCount: number;
  elevationRange: [number, number]; // min, max
  stlBaseThickness: number;
  stlMaxRelief: number;
}
