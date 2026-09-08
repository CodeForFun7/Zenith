import React, { useState } from 'react';
import { useUiStore } from '../../stores/ui.store';
import { useViewerStore } from '../../stores/viewer.store';
import { useImageStore } from '../../stores/image.store';
import { exportReconstructionData, ExportCategory, ExportFormat } from '../../services/export.service';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Download, Box, Cloud, Sparkles } from 'lucide-react';

export const ExportDialog: React.FC = () => {
  const { isExportModalOpen, setExportModalOpen, addToast } = useUiStore();
  const { settings } = useViewerStore();
  const { images, selectedImageId } = useImageStore();

  const activeImage = images.find((i) => i.id === selectedImageId) || images[0];

  const [category, setCategory] = useState<ExportCategory>('model');
  const [format, setFormat] = useState<ExportFormat>('obj');
  const [filename, setFilename] = useState(
    activeImage ? activeImage.name.replace(/\.[^/.]+$/, '') + '_3d' : 'terrain_reconstruction'
  );
  const [includeTexture, setIncludeTexture] = useState(true);
  const [isExporting, setIsExporting] = useState(false);

  const categories: { id: ExportCategory; label: string; icon: React.ReactNode; formats: ExportFormat[] }[] = [
    { id: 'model',      label: '3D Mesh',     icon: <Box size={14} />,      formats: ['obj', 'gltf', 'glb', 'stl'] },
    { id: 'pointcloud', label: 'Point Cloud',  icon: <Cloud size={14} />,    formats: ['ply', 'xyz'] },
    { id: 'splat',      label: 'Gaussian Splat', icon: <Sparkles size={14} />, formats: ['splat'] },
  ];

  const handleCategoryChange = (cat: ExportCategory) => {
    setCategory(cat);
    const target = categories.find((c) => c.id === cat);
    if (target && target.formats.length > 0) setFormat(target.formats[0]);
  };

  const handleExport = async () => {
    setIsExporting(true);
    const res = await exportReconstructionData({
      filename: filename || 'reconstruction',
      category,
      format,
      includeTexture,
      reliefScale: settings.reliefScale,
      baseThickness: settings.stlBaseThickness,
    });
    setIsExporting(false);

    if (res.success) {
      addToast(res.message, 'success');
      setExportModalOpen(false);
    } else {
      addToast(res.message, 'error');
    }
  };

  return (
    <Modal
      isOpen={isExportModalOpen}
      onClose={() => setExportModalOpen(false)}
      title="Export 3D Asset"
      subtitle="Select format and options"
      maxWidth="max-w-lg"
    >
      <div className="space-y-4">
        {/* Category Selector */}
        <div className="grid grid-cols-3 gap-2">
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => handleCategoryChange(cat.id)}
              className={`p-2.5 rounded border text-left flex flex-col gap-1.5 transition-all select-none ${
                category === cat.id
                  ? 'bg-zinc-800 border-zinc-600 text-white'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-300'
              }`}
            >
              <div className="flex items-center gap-1.5 font-medium text-xs">
                <span className={category === cat.id ? 'text-zinc-300' : 'text-zinc-600'}>
                  {cat.icon}
                </span>
                <span>{cat.label}</span>
              </div>
              <span className="text-[10px] font-mono text-zinc-600 uppercase">
                {cat.formats.join(' / ')}
              </span>
            </button>
          ))}
        </div>

        {/* Format Selector */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-medium text-zinc-400">Target Format</label>
          <div className="flex gap-2">
            {categories
              .find((c) => c.id === category)
              ?.formats.map((fmt) => (
                <button
                  key={fmt}
                  onClick={() => setFormat(fmt)}
                  className={`flex-1 py-1.5 rounded text-xs font-mono uppercase transition-colors border ${
                    format === fmt
                      ? 'bg-zinc-800 text-white border-zinc-600 font-semibold'
                      : 'bg-zinc-900 text-zinc-500 border-zinc-800 hover:text-zinc-300'
                  }`}
                >
                  .{fmt}
                </button>
              ))}
          </div>
        </div>

        {/* Filename Input */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-medium text-zinc-400">Output File Name</label>
          <div className="flex items-center bg-zinc-900 border border-zinc-800 rounded px-3 py-1.5">
            <input
              type="text"
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
              className="bg-transparent flex-1 outline-none font-mono text-xs text-zinc-200"
              placeholder="terrain_export"
            />
            <span className="text-zinc-600 font-mono text-xs">.{format}</span>
          </div>
        </div>

        {/* Options */}
        <div className="p-3 rounded bg-zinc-900 border border-zinc-800 space-y-2 text-xs">
          <label className="flex items-center gap-2 cursor-pointer text-zinc-400">
            <input
              type="checkbox"
              checked={includeTexture}
              onChange={(e) => setIncludeTexture(e.target.checked)}
              className="rounded bg-zinc-800 border-zinc-700 focus:ring-0"
            />
            <span>Include satellite texture maps</span>
          </label>
          <div className="text-[10px] text-zinc-600 font-mono">
            Relief Scale: {settings.reliefScale}x · Base: {settings.stlBaseThickness}mm
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-2 pt-2 border-t border-zinc-800">
          <Button size="sm" variant="ghost" onClick={() => setExportModalOpen(false)}>
            Cancel
          </Button>
          <Button
            size="sm"
            variant="secondary"
            icon={<Download size={13} />}
            isLoading={isExporting}
            onClick={handleExport}
          >
            Export
          </Button>
        </div>
      </div>
    </Modal>
  );
};
