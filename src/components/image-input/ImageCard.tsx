import React from 'react';
import { SatelliteImage } from '../../types/image';
import { X } from 'lucide-react';
import { ImageViewMode } from './ImageGallery';

interface ImageCardProps {
  image: SatelliteImage;
  isSelected: boolean;
  viewMode: ImageViewMode;
  onSelect: () => void;
  onRemove: (e: React.MouseEvent) => void;
}

export const ImageCard: React.FC<ImageCardProps> = ({
  image,
  isSelected,
  viewMode,
  onSelect,
  onRemove,
}) => {
  const selectedCls = isSelected
    ? 'bg-zinc-800 border-zinc-600 text-white'
    : 'bg-transparent border-zinc-800 hover:bg-zinc-900 text-zinc-400 hover:text-zinc-200';

  // Name-only mode: compact single-line chip
  if (viewMode === 'name') {
    return (
      <div
        onClick={onSelect}
        className={`group relative flex items-center gap-1.5 px-2 py-1 rounded cursor-pointer select-none transition-all duration-150 border shrink-0 ${selectedCls}`}
      >
        <span className="text-[11px] font-mono truncate max-w-[120px]">{image.name}</span>
        <button
          onClick={onRemove}
          className="opacity-0 group-hover:opacity-100 text-zinc-600 hover:text-rose-400 transition-opacity"
          title="Remove"
        >
          <X size={10} />
        </button>
      </div>
    );
  }

  // Preview mode: thumbnail + info
  return (
    <div
      onClick={onSelect}
      className={`group relative flex items-center gap-2 px-2 py-1.5 rounded cursor-pointer select-none transition-all duration-150 border shrink-0 max-w-[180px] ${selectedCls}`}
    >
      {/* Thumbnail */}
      <div className="w-9 h-9 rounded bg-zinc-900 border border-zinc-800 overflow-hidden shrink-0 flex items-center justify-center">
        {image.url ? (
          <img src={image.url} alt={image.name} className="w-full h-full object-cover" />
        ) : (
          <div className="w-4 h-4 rounded bg-zinc-700" />
        )}
      </div>

      {/* Info */}
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-medium truncate tracking-tight text-zinc-200">
          {image.name}
        </p>
        <p className="text-[10px] text-zinc-600 font-mono mt-0.5">
          {image.width} × {image.height}
        </p>
      </div>

      {/* Remove button */}
      <button
        onClick={onRemove}
        className="opacity-0 group-hover:opacity-100 p-0.5 text-zinc-600 hover:text-rose-400 rounded transition-opacity"
        title="Remove image"
      >
        <X size={11} />
      </button>
    </div>
  );
};
