import React, { useState } from 'react';
import { useUiStore } from '../../stores/ui.store';
import { useViewerStore } from '../../stores/viewer.store';
import { useImageStore } from '../../stores/image.store';
import { useGenerationStore } from '../../stores/generation.store';
import { exportMultipleFormats, ExportFormat } from '../../services/export.service';
import { openSaveFolderDialog } from '../../services/runtime.service';
import { isTauri } from '../../services/tauri.service';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Download, Box, Cloud, Sparkles, FolderOpen, CheckSquare, Square, Image as ImageIcon } from 'lucide-react';

const ALL_FORMATS: { format: ExportFormat; label: string; category: string; icon: React.ReactNode }[] = [
  { format: 'glb', label: '.glb', category: '3D Mesh', icon: <Box size={12} /> },
  { format: 'gltf', label: '.gltf', category: '3D Mesh', icon: <Box size={12} /> },
  { format: 'obj', label: '.obj', category: '3D Mesh', icon: <Box size={12} /> },
  { format: 'stl', label: '.stl', category: '3D Mesh', icon: <Box size={12} /> },
  { format: 'ply', label: '.ply', category: 'Point Cloud', icon: <Cloud size={12} /> },
  { format: 'xyz', label: '.xyz', category: 'Point Cloud', icon: <Cloud size={12} /> },
  { format: 'splat', label: '.splat', category: 'Gaussian Splat', icon: <Sparkles size={12} /> },
  { format: 'png', label: '.png', category: 'Depth Map', icon: <ImageIcon size={12} /> },
  { format: 'jpg', label: '.jpg', category: 'Depth Map', icon: <ImageIcon size={12} /> },
  { format: 'jpeg', label: '.jpeg', category: 'Depth Map', icon: <ImageIcon size={12} /> },
];

export const ExportDialog: React.FC = () => {
  const { isExportModalOpen, setExportModalOpen, addToast } = useUiStore();
  const { settings } = useViewerStore();
  const { images, selectedImageId } = useImageStore();
  const { result } = useGenerationStore();
  const activeImage = images.find((i) => i.id === selectedImageId) || images[0];

  const [selectedFormats, setSelectedFormats] = useState<Set<ExportFormat>>(new Set(['glb']));
  const [filename, setFilename] = useState(
    activeImage ? activeImage.name.replace(/\.[^/.]+$/, '') + '_3d' : 'terrain_reconstruction'
  );
  const [outputDir, setOutputDir] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const toggleFormat = (format: ExportFormat) => {
    setSelectedFormats((prev) => {
      const next = new Set(prev);
      if (next.has(format)) {
        if (next.size > 1) next.delete(format); // keep at least one
      } else {
        next.add(format);
      }
      return next;
    });
  };

  const handlePickFolder = async () => {
    const dir = await openSaveFolderDialog();
    if (dir) setOutputDir(dir);
  };

  const handleExport = async () => {
    let targetDir = outputDir?.trim();
    if (!targetDir) {
      if (isTauri()) {
        const picked = await openSaveFolderDialog();
        if (picked) {
          targetDir = picked;
          setOutputDir(picked);
        } else {
          addToast('Please select an output folder first', 'warning');
          return;
        }
      } else {
        targetDir = 'Downloads';
        setOutputDir('Downloads');
      }
    }

    const depthUrl = activeImage?.depthUrl || (result?.imageId === activeImage?.id ? result.depthMapUrl : undefined);
    const depthPngPath = result?.imageId === activeImage?.id ? result.depthPngPath : undefined;
    const glbPath = activeImage?.glbPath || (result?.imageId === activeImage?.id ? result.glbPath : undefined);
    const plyPath = activeImage?.plyPath || (result?.imageId === activeImage?.id ? result.plyPath : undefined);
    const originalImageUrl = activeImage?.url;

    setIsExporting(true);
    const res = await exportMultipleFormats({
      formats: Array.from(selectedFormats),
      baseFilename: filename || 'reconstruction',
      reliefScale: settings.reliefScale,
      baseThickness: settings.stlBaseThickness,
      outputDir: targetDir,
      depthUrl,
      depthPngPath,
      glbPath,
      plyPath,
      originalImageUrl,
    });
    setIsExporting(false);
    if (res.success) {
      addToast(res.message, 'success');
      setExportModalOpen(false);
    } else {
      addToast(res.message, 'error');
    }
  };

  // Group by category
  const categories = Array.from(new Set(ALL_FORMATS.map((f) => f.category)));

  return (
    <Modal
      isOpen={isExportModalOpen}
      onClose={() => setExportModalOpen(false)}
      title="Export 3D Assets & Depth Maps"
      subtitle="Select one or more formats and an output folder"
      maxWidth="max-w-lg"
    >
      <div className="space-y-4">
        {/* Format multi-select */}
        {categories.map((cat) => (
          <div key={cat} className="space-y-1.5">
            <label className="text-[11px] font-medium text-zinc-500 uppercase tracking-wider">{cat}</label>
            <div className="grid grid-cols-2 gap-1.5">
              {ALL_FORMATS.filter((f) => f.category === cat).map(({ format, label, icon }) => {
                const isSelected = selectedFormats.has(format);
                return (
                  <button
                    key={format}
                    onClick={() => toggleFormat(format)}
                    className={`flex items-center gap-2 px-3 py-2 rounded border text-xs font-mono transition-all ${
                      isSelected
                        ? 'bg-zinc-800 border-zinc-600 text-white'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-500 hover:text-zinc-300 hover:border-zinc-700'
                    }`}
                  >
                    {isSelected
                      ? <CheckSquare size={12} className="text-zinc-300 shrink-0" />
                      : <Square size={12} className="text-zinc-700 shrink-0" />}
                    <span className={isSelected ? 'text-zinc-300' : 'text-zinc-600'}>{icon}</span>
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        {/* Filename */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-medium text-zinc-400">Base File Name</label>
          <div className="flex items-center bg-zinc-900 border border-zinc-800 rounded px-3 py-1.5">
            <input
              type="text"
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
              className="bg-transparent flex-1 outline-none font-mono text-xs text-zinc-200"
              placeholder="terrain_export"
            />
            <span className="text-zinc-600 font-mono text-xs">.{'{'}format{'}'}</span>
          </div>
        </div>

        {/* Output folder picker */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-medium text-zinc-400">Output Folder</label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={outputDir ?? ''}
              onChange={(e) => setOutputDir(e.target.value)}
              placeholder="Select output folder or click Browse..."
              className="flex-1 px-3 py-1.5 rounded border border-zinc-800 bg-zinc-900 font-mono text-xs text-zinc-200 outline-none focus:border-zinc-700 truncate"
            />
            <Button size="sm" variant="ghost" icon={<FolderOpen size={13} />} onClick={handlePickFolder}>
              Browse
            </Button>
          </div>
        </div>


        {/* Footer */}
        <div className="flex justify-end gap-2 pt-2 border-t border-zinc-800">
          <Button size="sm" variant="ghost" onClick={() => setExportModalOpen(false)}>Cancel</Button>
          <Button
            size="sm"
            variant="secondary"
            icon={<Download size={13} />}
            isLoading={isExporting}
            onClick={handleExport}
          >
            Export {selectedFormats.size > 1 ? `${selectedFormats.size} Files` : ''}
          </Button>
        </div>
      </div>
    </Modal>
  );
};
