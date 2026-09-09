import { callTauriCommand, isTauri } from './tauri.service';

export type ExportCategory = 'model' | 'pointcloud' | 'splat';
export type ExportFormat = 'obj' | 'gltf' | 'glb' | 'stl' | 'ply' | 'xyz' | 'splat';

interface ExportOptions {
  filename: string;
  category: ExportCategory;
  format: ExportFormat;
  includeTexture: boolean;
  reliefScale: number;
  baseThickness: number;
  outputDir?: string;
}

interface MultiExportOptions {
  formats: ExportFormat[];
  baseFilename: string;
  includeTexture: boolean;
  reliefScale: number;
  baseThickness: number;
  outputDir: string;
}

export interface ExportResult {
  success: boolean;
  message: string;
  exportedFiles?: string[];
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
  const { content, isBinary } = generatePlaceholderContent(options.format, options.reliefScale, options.baseThickness);
  const filename = `${options.filename}.${options.format}`;

  if (isTauri() && options.outputDir) {
    const result = await callTauriCommand<{ success: boolean; exported: string[]; errors: string[] }>('export_files', {
      exports: [{ filename, content, isBinary }],
      outputDir: options.outputDir,
    });
    if (result?.success) {
      return { success: true, message: `Exported ${filename} to ${options.outputDir}`, exportedFiles: result.exported };
    }
    return { success: false, message: result?.errors.join(', ') ?? 'Export failed' };
  }

  // Browser fallback: trigger download
  const blob = new Blob([content], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  return { success: true, message: `Downloaded ${filename}` };
}

export async function exportMultipleFormats(options: MultiExportOptions): Promise<ExportResult> {
  const exports = options.formats.map((format) => {
    const filename = `${options.baseFilename}.${format}`;
    const { content, isBinary } = generatePlaceholderContent(format, options.reliefScale, options.baseThickness);
    return { filename, content, isBinary };
  });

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
    const blob = new Blob([exp.content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = exp.filename;
    a.click();
    URL.revokeObjectURL(url);
    await new Promise((r) => setTimeout(r, 100));
  }
  return { success: true, message: `Downloaded ${exports.length} file(s)` };
}
