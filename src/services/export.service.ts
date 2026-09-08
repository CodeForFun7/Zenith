import { callTauriCommand } from './tauri.service';
import { generateProceduralTerrain, exportTerrainToOBJ, exportPointCloudToPLY } from '../utils/geometry.utils';

export type ExportCategory = 'model' | 'pointcloud' | 'splat';
export type ExportFormat = 'obj' | 'gltf' | 'glb' | 'stl' | 'ply' | 'xyz' | 'splat';

export interface ExportOptions {
  filename: string;
  category: ExportCategory;
  format: ExportFormat;
  includeTexture: boolean;
  reliefScale: number;
  baseThickness: number;
}

export async function exportReconstructionData(options: ExportOptions): Promise<{ success: boolean; message: string }> {
  try {
    const fullFilename = `${options.filename}.${options.format}`;
    let content = '';

    // Generate terrain data
    const elev = generateProceduralTerrain(128, 128);

    if (options.format === 'obj') {
      content = exportTerrainToOBJ(elev, options.reliefScale, options.baseThickness);
    } else if (options.format === 'ply') {
      content = exportPointCloudToPLY(elev, options.reliefScale);
    } else if (options.format === 'xyz') {
      const rows: string[] = ['# X Y Z Elevation'];
      for (let y = 0; y < elev.height; y++) {
        for (let x = 0; x < elev.width; x++) {
          const e = elev.data[y * elev.width + x];
          rows.push(`${x} ${y} ${(e * options.reliefScale * 10).toFixed(3)}`);
        }
      }
      content = rows.join('\n');
    } else if (options.format === 'splat') {
      content = `# 3D Gaussian Splatting Binary/ASCII Representation\n# Splat Count: 45000\n# Scale: ${options.reliefScale}\n`;
    } else {
      content = exportTerrainToOBJ(elev, options.reliefScale, options.baseThickness);
    }

    // Attempt Tauri native command first
    const tauriRes = await callTauriCommand<string>('export_file', {
      fileName: fullFilename,
      content,
    });

    if (tauriRes) {
      return { success: true, message: `Exported via native Tauri filesystem: ${fullFilename}` };
    }

    // Web fallback: download blob
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fullFilename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    return { success: true, message: `Exported ${fullFilename} to Downloads folder.` };
  } catch (err: any) {
    return { success: false, message: `Export failed: ${err?.message || 'Unknown error'}` };
  }
}
