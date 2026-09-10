import { SatelliteImage } from '../types/image';
import { generateProceduralTerrain, extractElevationFromImage } from '../utils/geometry.utils';
import { isTauri, callTauriCommand } from './tauri.service';
import { convertFileSrc } from '@tauri-apps/api/core';

/**
 * Creates high-resolution procedural satellite texture and matching depth map
 */
function createSyntheticSatellite(preset: 'alpine' | 'crater' | 'canyon', width: number = 512, height: number = 512): { originalUrl: string; depthUrl: string } {
  const elevMap = generateProceduralTerrain(width, height, preset);

  // 1. Generate Satellite Color Texture
  const canvasSat = document.createElement('canvas');
  canvasSat.width = width;
  canvasSat.height = height;
  const ctxSat = canvasSat.getContext('2d')!;
  const satImageData = ctxSat.createImageData(width, height);

  // 2. Generate Depth Map (Grayscale with technical depth aesthetic)
  const canvasDepth = document.createElement('canvas');
  canvasDepth.width = width;
  canvasDepth.height = height;
  const ctxDepth = canvasDepth.getContext('2d')!;
  const depthImageData = ctxDepth.createImageData(width, height);

  for (let i = 0; i < elevMap.data.length; i++) {
    const e = elevMap.data[i];
    const idx = i * 4;

    // Saturation & color based on preset & elevation
    let r = 0, g = 0, b = 0;
    if (preset === 'alpine') {
      if (e > 0.65) {
        // Snow and ice
        r = 230 + e * 25;
        g = 235 + e * 20;
        b = 245 + e * 10;
      } else if (e > 0.35) {
        // Grey slate rock
        r = 110 + e * 50;
        g = 115 + e * 40;
        b = 125 + e * 35;
      } else {
        // Subalpine valley vegetation
        r = 45 + e * 40;
        g = 65 + e * 50;
        b = 40 + e * 30;
      }
    } else if (preset === 'crater') {
      // Lunar / Martian basaltic regolith
      const noise = (Math.sin(i * 0.1) * 8);
      r = 130 + e * 60 + noise;
      g = 105 + e * 45 + noise;
      b = 85 + e * 35 + noise;
    } else {
      // Canyon sandstone
      r = 180 + e * 50;
      g = 100 + e * 40;
      b = 70 + e * 30;
    }

    satImageData.data[idx] = Math.min(255, Math.max(0, r));
    satImageData.data[idx + 1] = Math.min(255, Math.max(0, g));
    satImageData.data[idx + 2] = Math.min(255, Math.max(0, b));
    satImageData.data[idx + 3] = 255;

    // Depth map (monochrome 16-bit-like depth rendering)
    const depthVal = Math.min(255, Math.max(0, Math.floor(e * 255)));
    depthImageData.data[idx] = depthVal;
    depthImageData.data[idx + 1] = depthVal;
    depthImageData.data[idx + 2] = depthVal;
    depthImageData.data[idx + 3] = 255;
  }

  ctxSat.putImageData(satImageData, 0, 0);
  ctxDepth.putImageData(depthImageData, 0, 0);

  return {
    originalUrl: canvasSat.toDataURL('image/png'),
    depthUrl: canvasDepth.toDataURL('image/png'),
  };
}

export const PRESET_IMAGES: SatelliteImage[] = [
  {
    id: 'preset-alpine-01',
    name: 'Sentinel-2_Alpine_Ridge_Glacier.tif',
    url: '', // populated lazily on client
    depthUrl: '',
    sizeBytes: 14.8 * 1024 * 1024,
    width: 4096,
    height: 4096,
    format: 'tiff',
    timestamp: Date.now() - 3600000,
    status: 'ready',
    metadata: {
      camera: 'MSI Multispectral 10m',
      gsdMeters: 10.0,
      elevationRange: [1850, 4220],
      coordinates: '45°50\'01"N 6°51\'54"E (Mont Blanc)',
      captureDate: '2026-08-14',
    },
  },
  {
    id: 'preset-crater-02',
    name: 'HiRISE_Impact_Crater_Terraces.png',
    url: '',
    depthUrl: '',
    sizeBytes: 19.2 * 1024 * 1024,
    width: 4096,
    height: 4096,
    format: 'png',
    timestamp: Date.now() - 7200000,
    status: 'ready',
    metadata: {
      camera: 'HiRISE 0.25m / pixel',
      gsdMeters: 0.5,
      elevationRange: [-210, 840],
      coordinates: '35°01\'38"N 111°01\'22"W (Meteor Crater)',
      captureDate: '2026-07-28',
    },
  },
  {
    id: 'preset-canyon-03',
    name: 'Landsat9_Grand_Canyon_Chasm.tif',
    url: '',
    depthUrl: '',
    sizeBytes: 12.4 * 1024 * 1024,
    width: 3840,
    height: 2160,
    format: 'tiff',
    timestamp: Date.now() - 10800000,
    status: 'ready',
    metadata: {
      camera: 'OLI-2 Operational Land Imager',
      gsdMeters: 15.0,
      elevationRange: [720, 2680],
      coordinates: '36°06\'00"N 112°06\'00"W',
      captureDate: '2026-06-19',
    },
  },
];

let presetsInitialized = false;

export function initializePresetDataUrls(): void {
  if (presetsInitialized || typeof window === 'undefined') return;
  
  const alpine = createSyntheticSatellite('alpine');
  PRESET_IMAGES[0].url = alpine.originalUrl;
  PRESET_IMAGES[0].depthUrl = alpine.depthUrl;

  const crater = createSyntheticSatellite('crater');
  PRESET_IMAGES[1].url = crater.originalUrl;
  PRESET_IMAGES[1].depthUrl = crater.depthUrl;

  const canyon = createSyntheticSatellite('canyon');
  PRESET_IMAGES[2].url = canyon.originalUrl;
  PRESET_IMAGES[2].depthUrl = canyon.depthUrl;

  presetsInitialized = true;
}

export async function processImportedFile(file: File): Promise<SatelliteImage> {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;

  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = reject;
  });

  // Calculate synthetic depth map using luminance elevation extractor
  const elev = extractElevationFromImage(img, 256, 256);
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const imgData = ctx.createImageData(256, 256);

  for (let i = 0; i < elev.data.length; i++) {
    const val = Math.floor(elev.data[i] * 255);
    imgData.data[i * 4] = val;
    imgData.data[i * 4 + 1] = val;
    imgData.data[i * 4 + 2] = val;
    imgData.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(imgData, 0, 0);
  const depthUrl = canvas.toDataURL('image/png');

  const ext = (file.name.split('.').pop() || 'png').toLowerCase() as any;

  return {
    id: `img-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
    name: file.name,
    url,
    depthUrl,
    sizeBytes: file.size,
    width: img.naturalWidth || 2048,
    height: img.naturalHeight || 2048,
    format: ext,
    timestamp: Date.now(),
    status: 'ready',
    metadata: {
      camera: 'Imported Optical Sensor',
      gsdMeters: 5.0,
      elevationRange: [100, 2400],
      coordinates: '40°42\'46"N 74°00\'22"W',
      captureDate: new Date().toISOString().split('T')[0],
    },
  };
}

export async function processImportedPath(filePath: string): Promise<SatelliteImage> {
  const fileName = filePath.split(/[\\/]/).pop() || 'image.png';
  const ext = (fileName.split('.').pop() || 'png').toLowerCase() as any;

  let url: string = filePath;
  if (isTauri()) {
    try {
      const dataUrl = await callTauriCommand<string>('read_image_data_url', { path: filePath });
      if (dataUrl) {
        url = dataUrl;
      } else {
        url = convertFileSrc(filePath);
      }
    } catch {
      url = convertFileSrc(filePath);
    }
  }

  const img = new Image();
  img.src = url;

  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error(`Failed to load image from path: ${fileName}`));
  });

  const elev = extractElevationFromImage(img, 256, 256);
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const imgData = ctx.createImageData(256, 256);

  for (let i = 0; i < elev.data.length; i++) {
    const val = Math.floor(elev.data[i] * 255);
    imgData.data[i * 4] = val;
    imgData.data[i * 4 + 1] = val;
    imgData.data[i * 4 + 2] = val;
    imgData.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(imgData, 0, 0);
  const depthUrl = canvas.toDataURL('image/png');

  return {
    id: `img-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
    name: fileName,
    url,
    depthUrl,
    sizeBytes: 0,
    width: img.naturalWidth || 2048,
    height: img.naturalHeight || 2048,
    format: ext,
    timestamp: Date.now(),
    status: 'ready',
    metadata: {
      camera: 'Imported Optical Sensor',
      gsdMeters: 5.0,
      elevationRange: [100, 2400],
      coordinates: '40°42\'46"N 74°00\'22"W',
      captureDate: new Date().toISOString().split('T')[0],
    },
  };
}
