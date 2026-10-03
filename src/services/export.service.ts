import { isTauri } from './tauri.service';

export type ExportCategory = 'model' | 'pointcloud' | 'splat' | 'depth';
export type ExportFormat = 'obj' | 'gltf' | 'glb' | 'stl' | 'ply' | 'xyz' | 'splat' | 'png' | 'jpg' | 'jpeg';

export interface ExportOptions {
  filename: string;
  category: ExportCategory;
  format: ExportFormat;
  reliefScale: number;
  baseThickness: number;
  outputDir?: string;
  depthUrl?: string;
  depthPngPath?: string;
  glbPath?: string;
  plyPath?: string;
  originalImageUrl?: string;
}

export interface MultiExportOptions {
  formats: ExportFormat[];
  baseFilename: string;
  reliefScale: number;
  baseThickness: number;
  outputDir: string;
  depthUrl?: string;
  depthPngPath?: string;
  glbPath?: string;
  plyPath?: string;
  originalImageUrl?: string;
}

export interface ExportResult {
  success: boolean;
  message: string;
  exportedFiles?: string[];
}

export interface ExportItem {
  filename: string;
  content: string;
  isBinary: boolean;
  sourcePath?: string;
}

function generatePlaceholderContent(format: ExportFormat, reliefScale: number, baseThickness: number): { content: string; isBinary: boolean } {
  const header = `# Zenith Export — Format: ${format.toUpperCase()} | Relief: ${reliefScale}x | Base: ${baseThickness}mm\n`;
  switch (format) {
    case 'obj':
      return { content: header + 'v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n', isBinary: false };
    case 'gltf':
      return {
        content: JSON.stringify({ asset: { version: '2.0', generator: 'Zenith' }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [] }, null, 2),
        isBinary: false,
      };
    case 'ply':
      return { content: header + 'ply\nformat ascii 1.0\nelement vertex 0\nend_header\n', isBinary: false };
    case 'stl':
      return {
        content: `solid ZenithTerrain\nfacet normal 0 0 1\n  outer loop\n    vertex 0 0 0\n    vertex 1 0 0\n    vertex 0 1 0\n  endloop\nendfacet\nendsolid ZenithTerrain\n`,
        isBinary: false,
      };
    case 'xyz':
      return { content: `# Zenith Point Cloud Export (X Y Z)\n0.000 0.000 0.000\n1.000 0.000 0.500\n0.000 1.000 0.800\n`, isBinary: false };
    default:
      return { content: header + `[${format.toUpperCase()} export placeholder]\n`, isBinary: false };
  }
}

/**
 * Converts an image source URL or Data URL to PNG, JPG, or JPEG base64 data URL
 */
export async function convertImageToFormat(sourceUrl: string, format: 'png' | 'jpg' | 'jpeg'): Promise<string> {
  let resolvedUrl = sourceUrl;
  if (isTauri() && (sourceUrl.startsWith('C:') || sourceUrl.startsWith('c:') || sourceUrl.startsWith('/') || sourceUrl.startsWith('\\'))) {
    try {
      const { convertFileSrc } = await import('@tauri-apps/api/core');
      resolvedUrl = convertFileSrc(sourceUrl);
    } catch {
      // fallback
    }
  }

  // If already a matching data URL, return directly
  if (format === 'png' && resolvedUrl.startsWith('data:image/png;base64,')) {
    return resolvedUrl;
  }
  if ((format === 'jpg' || format === 'jpeg') && resolvedUrl.startsWith('data:image/jpeg;base64,')) {
    return resolvedUrl;
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width || 1024;
        canvas.height = img.naturalHeight || img.height || 1024;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas 2D context unavailable'));
          return;
        }
        if (format === 'jpg' || format === 'jpeg') {
          ctx.fillStyle = '#000000';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        ctx.drawImage(img, 0, 0);
        const mime = format === 'png' ? 'image/png' : 'image/jpeg';
        const dataUrl = canvas.toDataURL(mime, 0.95);
        resolve(dataUrl);
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = (e) => reject(new Error('Failed to load image for conversion: ' + String(e)));
    img.src = resolvedUrl;
  });
}

function createPlaceholderDepthMap(format: 'png' | 'jpg' | 'jpeg'): string {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 512, 512);
    grad.addColorStop(0, '#0000ff');
    grad.addColorStop(0.25, '#00ffff');
    grad.addColorStop(0.5, '#00ff00');
    grad.addColorStop(0.75, '#ffff00');
    grad.addColorStop(1, '#ff0000');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);
  }
  const mime = format === 'png' ? 'image/png' : 'image/jpeg';
  return canvas.toDataURL(mime, 0.95);
}

export async function exportReconstructionData(options: ExportOptions): Promise<ExportResult> {
  return exportMultipleFormats({
    formats: [options.format],
    baseFilename: options.filename,
    reliefScale: options.reliefScale,
    baseThickness: options.baseThickness,
    outputDir: options.outputDir || 'Downloads',
    depthUrl: options.depthUrl,
    depthPngPath: options.depthPngPath,
    glbPath: options.glbPath,
    plyPath: options.plyPath,
    originalImageUrl: options.originalImageUrl,
  });
}

export async function exportMultipleFormats(options: MultiExportOptions): Promise<ExportResult> {
  const exports: ExportItem[] = [];

  for (const format of options.formats) {
    if (format === 'png' || format === 'jpg' || format === 'jpeg') {
      const isDepthTagged = options.baseFilename.toLowerCase().includes('depth');
      const filename = isDepthTagged ? `${options.baseFilename}.${format}` : `${options.baseFilename}_depth.${format}`;
      const depthSource = options.depthUrl || options.originalImageUrl;

      let content = '';
      if (depthSource) {
        try {
          content = await convertImageToFormat(depthSource, format);
        } catch {
          content = createPlaceholderDepthMap(format);
        }
      } else {
        content = createPlaceholderDepthMap(format);
      }

      // If format is png and we have depthPngPath on disk, pass sourcePath as well
      const sourcePath = format === 'png' && options.depthPngPath && options.depthPngPath.trim() !== ''
        ? options.depthPngPath
        : undefined;

      exports.push({
        filename,
        content,
        isBinary: true,
        sourcePath,
      });
    } else if (format === 'glb') {
      const filename = `${options.baseFilename}.glb`;
      const { content, isBinary } = generatePlaceholderContent('glb', options.reliefScale, options.baseThickness);
      exports.push({
        filename,
        content,
        isBinary,
        sourcePath: options.glbPath && options.glbPath.trim() !== '' ? options.glbPath : undefined,
      });
    } else if (format === 'ply') {
      const filename = `${options.baseFilename}.ply`;
      const { content, isBinary } = generatePlaceholderContent('ply', options.reliefScale, options.baseThickness);
      exports.push({
        filename,
        content,
        isBinary,
        sourcePath: options.plyPath && options.plyPath.trim() !== '' ? options.plyPath : undefined,
      });
    } else {
      const filename = `${options.baseFilename}.${format}`;
      const { content, isBinary } = generatePlaceholderContent(format, options.reliefScale, options.baseThickness);
      exports.push({
        filename,
        content,
        isBinary,
      });
    }
  }

  const cleanOutputDir = options.outputDir ? options.outputDir.trim().replace(/^["']|["']$/g, '') : '';

  if (isTauri() && cleanOutputDir) {
    const payloadExports = exports.map((e) => {
      // Strip any data URL prefix to ensure pure base64 for binary files
      const rawContent = e.content.includes(';base64,') ? e.content.split(';base64,')[1] : e.content;
      return {
        filename: e.filename,
        content: rawContent,
        isBinary: e.isBinary,
        sourcePath: e.sourcePath,
      };
    });

    try {
      const { invoke } = await import('@tauri-apps/api/core');
      const result = await invoke<{ success: boolean; exported: string[]; errors: string[] }>('export_files', {
        exports: payloadExports,
        outputDir: cleanOutputDir,
      });

      if (result && result.success) {
        return {
          success: true,
          message: `Exported ${result.exported.length} file(s) to ${cleanOutputDir}`,
          exportedFiles: result.exported,
        };
      }

      const errMsg = result?.errors?.length ? result.errors.join(', ') : 'Failed to write exported files';
      return { success: false, message: `Export error: ${errMsg}` };
    } catch (err: any) {
      console.error('Tauri export_files invocation error:', err);
      return { success: false, message: `Export failed: ${err?.message || String(err)}` };
    }
  }

  // Browser fallback: trigger client downloads
  for (const exp of exports) {
    if (exp.isBinary && exp.content.startsWith('data:')) {
      const a = document.createElement('a');
      a.href = exp.content;
      a.download = exp.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } else {
      const blob = new Blob([exp.content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = exp.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  return { success: true, message: `Downloaded ${exports.length} file(s)` };
}
