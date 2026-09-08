import React, { useRef, useState } from 'react';
import { useImageStore } from '../../stores/image.store';
import { useUiStore } from '../../stores/ui.store';
import { ImageCard } from './ImageCard';
import { Plus, Trash2, LayoutList, Image } from 'lucide-react';
import { processImportedFile } from '../../services/image.service';
import { validateImageFile } from '../../utils/validation.utils';

export type ImageViewMode = 'preview' | 'name';

export const ImageGallery: React.FC = () => {
  const { images, selectedImageId, selectImage, removeImage, addImage, clearAllImages } = useImageStore();
  const { addToast } = useUiStore();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [viewMode, setViewMode] = useState<ImageViewMode>('preview');

  const handleFiles = async (files: FileList | null) => {
    if (!files) return;
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const val = validateImageFile(file);
      if (!val.valid) {
        addToast(val.error || 'Invalid file', 'error');
        continue;
      }
      try {
        const item = await processImportedFile(file);
        addImage(item);
      } catch (err: any) {
        addToast(err?.message, 'error');
      }
    }
  };

  return (
    <div
      className={`flex items-center gap-2 px-3 bg-zinc-950 border-b border-zinc-800 shrink-0 select-none ${
        viewMode === 'preview' ? 'py-1.5 overflow-x-auto' : 'py-1 flex-wrap'
      }`}
    >
      <input
        id="image-upload-input"
        type="file"
        ref={fileInputRef}
        onChange={(e) => handleFiles(e.target.files)}
        multiple
        accept=".png,.jpg,.jpeg,.tif,.tiff,.webp"
        className="hidden"
      />

      {/* Label */}
      <span className="text-[10px] font-mono uppercase text-zinc-600 tracking-widest shrink-0">
        Images ({images.length})
      </span>

      {/* View Mode Toggle */}
      <button
        onClick={() => setViewMode(viewMode === 'preview' ? 'name' : 'preview')}
        className="p-1 rounded text-zinc-600 hover:text-zinc-300 hover:bg-zinc-800 transition-colors shrink-0"
        title={viewMode === 'preview' ? 'Switch to name-only view' : 'Switch to preview view'}
      >
        {viewMode === 'preview' ? <LayoutList size={12} /> : <Image size={12} />}
      </button>

      <div className="w-px h-4 bg-zinc-800 shrink-0" />

      {/* Image Cards */}
      <div className={`flex items-center gap-1.5 ${viewMode === 'name' ? 'flex-wrap' : ''}`}>
        {images.map((img) => (
          <ImageCard
            key={img.id}
            image={img}
            viewMode={viewMode}
            isSelected={selectedImageId === img.id}
            onSelect={() => selectImage(img.id)}
            onRemove={(e) => {
              e.stopPropagation();
              removeImage(img.id);
            }}
          />
        ))}
      </div>

      {/* Add More */}
      <button
        onClick={() => fileInputRef.current?.click()}
        className={`rounded border border-dashed border-zinc-800 hover:border-zinc-600 bg-transparent hover:bg-zinc-900 text-zinc-500 hover:text-zinc-300 text-xs flex items-center gap-1.5 shrink-0 transition-colors ${
          viewMode === 'preview' ? 'h-9 px-2.5' : 'h-6 px-2'
        }`}
      >
        <Plus size={11} />
        <span>Add</span>
      </button>

      {/* Clear All */}
      {images.length > 0 && (
        <button
          onClick={() => {
            clearAllImages();
            addToast('Cleared all images', 'info');
          }}
          className="p-1.5 rounded text-zinc-700 hover:text-rose-400 hover:bg-zinc-900 text-xs flex items-center shrink-0 ml-auto transition-colors"
          title="Clear all images"
        >
          <Trash2 size={12} />
        </button>
      )}
    </div>
  );
};
