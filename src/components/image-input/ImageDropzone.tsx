import React, { useRef, useState, useCallback } from 'react';
import { UploadCloud, Image as ImageIcon } from 'lucide-react';
import { validateImageFile } from '../../utils/validation.utils';
import { processImportedFile } from '../../services/image.service';
import { useImageStore } from '../../stores/image.store';
import { useUiStore } from '../../stores/ui.store';
import { Button } from '../ui/Button';

export const ImageDropzone: React.FC = () => {
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { addImage, initializePresets } = useImageStore();
  const { addToast } = useUiStore();
  const dragCounter = useRef(0);

  const handleFiles = useCallback(async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const validation = validateImageFile(file);
      if (!validation.valid) { addToast(validation.error || 'Invalid file format', 'error'); continue; }
      try {
        const satImage = await processImportedFile(file);
        addImage(satImage);
        addToast(`Imported ${file.name}`, 'success');
      } catch (err: any) {
        addToast(`Failed to parse ${file.name}: ${err?.message}`, 'error');
      }
    }
  }, [addImage, addToast]);

  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current++;
    setIsDragOver(true);
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'copy';
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current--;
    if (dragCounter.current <= 0) {
      dragCounter.current = 0;
      setIsDragOver(false);
    }
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current = 0;
    setIsDragOver(false);
    handleFiles(e.dataTransfer.files);
  }, [handleFiles]);

  return (
    <div
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`relative z-10 h-full min-h-[180px] w-full border border-dashed rounded flex flex-col items-center justify-center p-6 text-center select-none transition-colors pointer-events-auto ${
        isDragOver
          ? 'border-zinc-400 bg-zinc-900/60 scale-[1.01]'
          : 'border-zinc-800 bg-transparent hover:border-zinc-700'
      }`}
    >
      <input
        type="file"
        id="image-upload-input"
        ref={fileInputRef}
        onChange={(e) => handleFiles(e.target.files)}
        multiple
        accept=".png,.jpg,.jpeg,.tif,.tiff,.webp"
        className="hidden"
      />

      <div className="w-10 h-10 rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-500 mb-3">
        <UploadCloud size={20} />
      </div>

      <h4 className="text-sm font-semibold text-zinc-300 mb-1">Import Images</h4>
      <p className="text-xs text-zinc-500 max-w-xs mb-4">
        Drop satellite or aerial imagery here, or click to browse.
      </p>

      <div className="flex items-center gap-3">
        <Button size="sm" variant="primary" icon={<ImageIcon size={13} />} onClick={() => fileInputRef.current?.click()}>
          Select Images
        </Button>
        <Button size="sm" variant="ghost" onClick={() => { initializePresets(); addToast('Loaded demo satellite presets', 'info'); }}>
          Load Demo
        </Button>
      </div>

      <div className="mt-4 text-[10px] text-zinc-700 font-mono tracking-wider uppercase">
        TIFF · PNG · JPEG · WEBP
      </div>

      {isDragOver && (
        <div className="absolute inset-0 rounded border-2 border-zinc-400 bg-zinc-900/40 flex items-center justify-center pointer-events-none">
          <span className="text-zinc-300 font-semibold text-sm">Drop to Import</span>
        </div>
      )}
    </div>
  );
};
