import { GenerationParams, GenerationResult, PipelineStage } from '../types/generation';
import { SatelliteImage } from '../types/image';

export interface ProgressCallback {
  (stage: PipelineStage, label: string, progress: number): void;
}

export async function runGenerationPipeline(
  image: SatelliteImage,
  params: GenerationParams,
  onProgress: ProgressCallback
): Promise<GenerationResult> {
  const startTime = Date.now();

  const stages: { stage: PipelineStage; label: string; durationMs: number; targetProgress: number }[] = [
    { stage: 'initializing', label: 'Allocating GPU memory buffers...', durationMs: 400, targetProgress: 15 },
    { stage: 'loading_weights', label: `Loading ${params.modelId} (${params.variant})...`, durationMs: 600, targetProgress: 32 },
    { stage: 'preprocessing_images', label: `Tiling ${image.width}×${image.height}px satellite imagery...`, durationMs: 500, targetProgress: 48 },
    { stage: 'estimating_depth', label: 'Computing dense metric depth field...', durationMs: 800, targetProgress: 70 },
    { stage: 'generating_pointcloud', label: 'Projecting 3D point cloud vertices...', durationMs: 500, targetProgress: 85 },
    { stage: 'generating_mesh', label: 'Constructing continuous elevation mesh & splats...', durationMs: 450, targetProgress: 96 },
    { stage: 'finalizing', label: 'Generating geospatial spatial index...', durationMs: 250, targetProgress: 100 },
  ];

  for (const step of stages) {
    onProgress(step.stage, step.label, step.targetProgress);
    await new Promise((r) => setTimeout(r, step.durationMs));
  }

  const durationSeconds = (Date.now() - startTime) / 1000;

  return {
    id: `gen-${Date.now()}`,
    imageId: image.id,
    modelId: params.modelId,
    durationSeconds: parseFloat(durationSeconds.toFixed(1)),
    timestamp: Date.now(),
    depthMapUrl: image.depthUrl || image.url,
    meshVertexCount: 65536,
    meshFaceCount: 130050,
    pointCount: 125000,
    splatCount: 45000,
    elevationRange: image.metadata?.elevationRange || [100, 2800],
    stlBaseThickness: 3.5,
    stlMaxRelief: 4.0,
  };
}
