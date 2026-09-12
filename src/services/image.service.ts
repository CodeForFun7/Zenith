import { SatelliteImage } from '../types/image';
import { isTauri, callTauriCommand } from './tauri.service';
import { convertFileSrc } from '@tauri-apps/api/core';

export const PRESET_IMAGES: SatelliteImage[] = [];

export function initializePresetDataUrls(): void {
  // Demo presets removed
}

export async function processImportedFile(file: File): Promise<SatelliteImage> {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;

  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = reject;
  });

  let filePath = (file as any).path as string | undefined;

  // In Tauri, if no path is attached to the File object, save to temporary cache file
  if (!filePath && isTauri()) {
    try {
      const reader = new FileReader();
      const base64Promise = new Promise<string>((res, rej) => {
        reader.onload = () => res(reader.result as string);
        reader.onerror = rej;
      });
      reader.readAsDataURL(file);
      const b64 = await base64Promise;
      const savedPath = await callTauriCommand<string>('save_temp_image', {
        filename: file.name,
        base64Data: b64,
      });
      if (savedPath) {
        filePath = savedPath;
      }
    } catch (err) {
      console.warn('Could not save temporary image in Tauri:', err);
    }
  }

  const ext = (file.name.split('.').pop() || 'png').toLowerCase() as any;

  return {
    id: `img-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
    name: file.name,
    url,
    path: filePath,
    depthUrl: undefined,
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

  return {
    id: `img-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
    name: fileName,
    url,
    path: filePath,
    depthUrl: undefined,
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
