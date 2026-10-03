import { GenerationParams, GenerationResult, PipelineStage } from '../types/generation';
import { SatelliteImage } from '../types/image';
import { callTauriCommand, isTauri } from './tauri.service';
import { listen } from '@tauri-apps/api/event';

export interface ProgressCallback {
  (stage: PipelineStage, label: string, progress: number): void;
}

// Maps Python progress step slugs to pipeline stage labels
const STEP_TO_STAGE: Record<string, { stage: PipelineStage; label: string }> = {
  starting:              { stage: 'initializing',          label: 'Starting inference...' },
  loading:               { stage: 'initializing',          label: 'Initialising...' },
  loading_model:         { stage: 'loading_weights',       label: 'Loading Depth Anything V2 ViT-G...' },
  loading_weights:       { stage: 'loading_weights',       label: 'Loading checkpoint weights...' },
  cuda_detected:         { stage: 'loading_weights',       label: 'GPU detected — moving model to CUDA...' },
  mps_detected:          { stage: 'loading_weights',       label: 'Apple Silicon GPU detected...' },
  cpu_mode:              { stage: 'loading_weights',       label: 'Running on CPU (may be slow)...' },
  loading_image:         { stage: 'preprocessing_images',  label: 'Loading input image...' },
  estimating_depth:      { stage: 'estimating_depth',      label: 'Running depth estimation (ViT-G)...' },
  depth_done:            { stage: 'estimating_depth',      label: 'Depth estimation complete' },
  saving_depth:          { stage: 'estimating_depth',      label: 'Saving depth map...' },
  generating_pointcloud: { stage: 'generating_pointcloud', label: 'Generating point cloud (terrain.ply)...' },
  pointcloud_done:       { stage: 'generating_pointcloud', label: 'Point cloud saved' },
  generating_mesh:       { stage: 'generating_mesh',       label: 'Generating 3D mesh (terrain.glb)...' },
  mesh_done:             { stage: 'generating_mesh',       label: 'GLB mesh saved' },
  complete:              { stage: 'finalizing',            label: 'Pipeline complete' },
};

import { convertFileSrc } from '@tauri-apps/api/core';

export async function runGenerationPipeline(
  image: SatelliteImage,
  params: GenerationParams,
  onProgress: ProgressCallback
): Promise<GenerationResult> {
  const startTime = Date.now();

  if (!isTauri()) {
    // Development fallback — simulate stages
    return _simulatePipeline(image, params, onProgress, startTime);
  }

  // Derive a timestamped output directory inside Zenith's data dir
  const zenithDataDir = await callTauriCommand<string>('get_zenith_data_dir');
  if (!zenithDataDir) throw new Error('Could not determine Zenith data directory.');

  const genId = `gen-${Date.now()}`;
  const outputDir = `${zenithDataDir}/outputs/${genId}`;

  // The image must have a filesystem path for real inference
  const inputPath = (image as any).path || image.url;
  if (!inputPath) throw new Error('Image has no filesystem path. Please import a local file.');

  let unlistenProgress: (() => void) | null = null;

  try {
    unlistenProgress = await listen<any>(
      'zenith://inference-progress',
      (event) => {
        const payload = event.payload;
        const stepKey = payload.step || payload.stage || 'estimating_depth';
        const message = payload.message || 'Processing...';
        const percent = typeof payload.percent === 'number'
          ? payload.percent
          : Math.round((payload.progress || 0) * 100);

        const mapped = STEP_TO_STAGE[stepKey];
        if (mapped) {
          onProgress(mapped.stage, message || mapped.label, percent);
        } else {
          onProgress('estimating_depth', message, percent);
        }
      }
    );

    onProgress('initializing', 'Preparing pipeline...', 3);

    // Call the Tauri run_inference command
    const raw = await callTauriCommand<any>('run_inference', {
      modelId:   params.modelId,
      inputPath,
      outputDir,
      variant:   params.variant,
    });

    if (!raw || !raw.success) {
      throw new Error(raw?.error || 'Inference returned a failure result.');
    }

    const durationSeconds = (Date.now() - startTime) / 1000;
    onProgress('completed', 'Reconstruction Complete', 100);

    let depthUrl = '';
    if (raw.depth_path) {
      try {
        const dataUrl = await callTauriCommand<string>('read_image_data_url', { path: raw.depth_path });
        depthUrl = dataUrl || convertFileSrc(raw.depth_path);
      } catch (err) {
        console.warn('Failed to read depth map data URL, fallback to convertFileSrc:', err);
        depthUrl = convertFileSrc(raw.depth_path);
      }
    }

    return {
      id:              genId,
      imageId:         image.id,
      modelId:         params.modelId,
      durationSeconds: parseFloat(durationSeconds.toFixed(1)),
      timestamp:       Date.now(),
      depthMapUrl:     depthUrl,
      depthPngPath:    raw.depth_path  ?? '',
      plyPath:         raw.ply_path    ?? '',
      glbPath:         raw.glb_path    ?? '',
      outputDir:       raw.output_dir  ?? outputDir,
      meshVertexCount: 0,
      meshFaceCount:   0,
      pointCount:      0,
      splatCount:      0,
      elevationRange:  [0, 1],
      stlBaseThickness: 3.5,
      stlMaxRelief:    4.0,
    };
  } finally {
    if (unlistenProgress) unlistenProgress();
  }
}

/**
 * Generates an RGB temperature scale (Jet colormap) depth map data URL from an input image
 */
async function generateSimulatedTemperatureDepthMap(imageUrl: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width || 512;
        canvas.height = img.naturalHeight || img.height || 512;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(imageUrl);
          return;
        }
        ctx.drawImage(img, 0, 0);
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = imgData.data;
        for (let i = 0; i < data.length; i += 4) {
          const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          const v = gray / 255;
          // Jet colormap RGB temperature scale: blue (cold/far) -> cyan -> green -> yellow -> red (hot/near)
          const r = Math.max(0, Math.min(1, 1.5 - Math.abs(v * 4 - 3)));
          const g = Math.max(0, Math.min(1, 1.5 - Math.abs(v * 4 - 2)));
          const b = Math.max(0, Math.min(1, 1.5 - Math.abs(v * 4 - 1)));
          data[i] = Math.round(r * 255);
          data[i + 1] = Math.round(g * 255);
          data[i + 2] = Math.round(b * 255);
        }
        ctx.putImageData(imgData, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(imageUrl);
      }
    };
    img.onerror = () => resolve(imageUrl);
    img.src = imageUrl;
  });
}

// ------------------------------------------------------------------ //
// Development / non-Tauri simulation
// ------------------------------------------------------------------ //
async function _simulatePipeline(
  image: SatelliteImage,
  params: GenerationParams,
  onProgress: ProgressCallback,
  startTime: number
): Promise<GenerationResult> {
  const stages: { stage: PipelineStage; label: string; durationMs: number; targetProgress: number }[] = [
    { stage: 'initializing',          label: 'Allocating GPU memory buffers...',            durationMs: 400,  targetProgress: 15  },
    { stage: 'loading_weights',       label: `Loading ${params.modelId} (${params.variant})...`, durationMs: 600, targetProgress: 32 },
    { stage: 'preprocessing_images',  label: `Tiling ${image.width}×${image.height}px imagery...`, durationMs: 500, targetProgress: 48 },
    { stage: 'estimating_depth',      label: 'Computing dense metric depth field...',       durationMs: 800,  targetProgress: 70  },
    { stage: 'generating_pointcloud', label: 'Projecting 3D point cloud vertices...',       durationMs: 500,  targetProgress: 85  },
    { stage: 'generating_mesh',       label: 'Constructing elevation mesh...',              durationMs: 450,  targetProgress: 96  },
    { stage: 'finalizing',            label: 'Generating geospatial spatial index...',      durationMs: 250,  targetProgress: 100 },
  ];

  for (const step of stages) {
    onProgress(step.stage, step.label, step.targetProgress);
    await new Promise((r) => setTimeout(r, step.durationMs));
  }

  const durationSeconds = (Date.now() - startTime) / 1000;
  const simulatedDepthUrl = image.depthUrl || (await generateSimulatedTemperatureDepthMap(image.url));

  return {
    id:              `gen-${Date.now()}`,
    imageId:         image.id,
    modelId:         params.modelId,
    durationSeconds: parseFloat(durationSeconds.toFixed(1)),
    timestamp:       Date.now(),
    depthMapUrl:     simulatedDepthUrl,
    depthPngPath:    '',
    plyPath:         '',
    glbPath:         '',
    outputDir:       '',
    meshVertexCount: 65536,
    meshFaceCount:   130050,
    pointCount:      125000,
    splatCount:      45000,
    elevationRange:  image.metadata?.elevationRange || [100, 2800],
    stlBaseThickness: 3.5,
    stlMaxRelief:    4.0,
  };
}
