import { callTauriCommand, isTauri } from './tauri.service';

export type ExportCategory = 'model' | 'pointcloud' | 'splat' | 'depth';
export type ExportFormat = 'obj' | 'gltf' | 'glb' | 'stl' | 'ply' | 'xyz' | 'splat' | 'png' | 'jpg' | 'jpeg';

interface ExportOptions {
  filename: string;
  category: ExportCategory;
  format: ExportFormat;
  includeTexture: boolean;
  reliefScale: number;
  baseThickness: number;
  outputDir?: string;
  depthUrl?: string;
  depthPngPath?: string;
  glbPath?: string;
  plyPath?: string;
}

interface MultiExportOptions {
  formats: ExportFormat[];
  baseFilename: string;
  includeTexture: boolean;
  reliefScale: number;
  baseThickness: number;
  outputDir: string;
  depthUrl?: string;
  depthPngPath?: string;
  glbPath?: string;
  plyPath?: string;
}

export interface ExportResult {
  success: boolean;
  message: string;
  exportedFiles?: string[];
}

interface ExportRequest {
  filename: string;
  content: string;
  isBinary: boolean;
  sourcePath?: string;
}

const DEPTH_FORMATS = new Set<ExportFormat>(['png', 'jpg', 'jpeg']);

function safeBaseFilename(filename: string): string {
  const cleaned = filename.trim().replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').replace(/[. ]+$/g, '');
  return cleaned || 'reconstruction';
}

function convertDepthImage(sourceUrl: string, format: 'png' | 'jpg' | 'jpeg'): Promise<string> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth || image.width;
      canvas.height = image.naturalHeight || image.height;
      const context = canvas.getContext('2d');
      if (!context) {
        reject(new Error('Canvas image conversion is unavailable'));
        return;
      }

      if (format !== 'png') {
        context.fillStyle = '#000000';
        context.fillRect(0, 0, canvas.width, canvas.height);
      }
      context.drawImage(image, 0, 0);
      resolve(canvas.toDataURL(format === 'png' ? 'image/png' : 'image/jpeg', 0.95));
    };
    image.onerror = () => reject(new Error('The generated depth map could not be loaded'));
    image.src = sourceUrl;
  });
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
    default:
      return { content: header + `[${format.toUpperCase()} export placeholder]\n`, isBinary: false };
  }
}

export async function exportReconstructionData(options: ExportOptions): Promise<ExportResult> {
  return exportMultipleFormats({
    formats: [options.format],
    baseFilename: options.filename,
    includeTexture: options.includeTexture,
    reliefScale: options.reliefScale,
    baseThickness: options.baseThickness,
    outputDir: options.outputDir || '',
    depthUrl: options.depthUrl,
    depthPngPath: options.depthPngPath,
    glbPath: options.glbPath,
    plyPath: options.plyPath,
  });
}

export async function exportMultipleFormats(options: MultiExportOptions): Promise<ExportResult> {
  const baseFilename = safeBaseFilename(options.baseFilename);
  const exports: ExportRequest[] = [];

  for (const format of options.formats) {
    if (DEPTH_FORMATS.has(format)) {
      if (!options.depthUrl) {
        return { success: false, message: 'Generate a depth map before exporting an image format.' };
      }

      const depthFormat = format as 'png' | 'jpg' | 'jpeg';
      const filename = `${baseFilename}_depth.${format}`;
      const useSourcePng = isTauri() && depthFormat === 'png' && Boolean(options.depthPngPath);
      let content = '';
      if (!useSourcePng) {
        try {
          content = await convertDepthImage(options.depthUrl, depthFormat);
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          return { success: false, message: `Depth map conversion failed: ${message}` };
        }
      }
      exports.push({
        filename,
        content,
        isBinary: !useSourcePng,
        sourcePath: useSourcePng ? options.depthPngPath : undefined,
      });
      continue;
    }

    const sourcePath = format === 'glb' ? options.glbPath : format === 'ply' ? options.plyPath : undefined;
    if ((format === 'glb' || format === 'ply') && !sourcePath) {
      return { success: false, message: `Generate a ${format.toUpperCase()} file before exporting it.` };
    }

    const { content, isBinary } = generatePlaceholderContent(format, options.reliefScale, options.baseThickness);
    exports.push({
      filename: `${baseFilename}.${format}`,
      content: sourcePath ? '' : content,
      isBinary: sourcePath ? false : isBinary,
      sourcePath,
    });
  }

  if (isTauri()) {
    const result = await callTauriCommand<{ success: boolean; exported: string[]; errors: string[] }>('export_files', {
      exports,
      outputDir: options.outputDir,
    });
    if (!result) return { success: false, message: 'Export command failed' };
    if (result.success) {
      return {
        success: true,
        message: `Exported ${result.exported.length} file(s) to ${options.outputDir}`,
        exportedFiles: result.exported,
      };
    }
    return { success: false, message: `Export errors: ${result.errors.join(', ')}` };
  }

  // Browser fallback
  for (const exp of exports) {
    if (exp.sourcePath) {
      return { success: false, message: 'Generated files can only be copied by the desktop app.' };
    }

    const isDataUrl = exp.content.startsWith('data:');
    const url = isDataUrl
      ? exp.content
      : URL.createObjectURL(new Blob([exp.content], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = exp.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    if (!isDataUrl) URL.revokeObjectURL(url);
    await new Promise((r) => setTimeout(r, 100));
  }
  return { success: true, message: `Downloaded ${exports.length} file(s)` };
}
