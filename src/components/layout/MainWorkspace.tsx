import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useImageStore } from '../../stores/image.store';
import { useViewerStore } from '../../stores/viewer.store';
import { useUiStore } from '../../stores/ui.store';
import { useGenerationStore } from '../../stores/generation.store';
import { Box } from 'lucide-react';
import { ImageDropzone } from '../image-input/ImageDropzone';
import { ImageGallery } from '../image-input/ImageGallery';
import { ImageComparisonViewer } from '../image-input/ImageComparisonViewer';
import { ViewerTabs } from '../viewer/ViewerTabs';
import { ThreeCanvas } from '../viewer/ThreeCanvas';
import { ViewerControls } from '../viewer/ViewerControls';
import { ReliefControlPanel } from '../viewer/ReliefControlPanel';

export const MainWorkspace: React.FC = () => {
  const { images, selectedImageId } = useImageStore();
  const { result } = useGenerationStore();
  const { isFullscreen: isViewerFullscreen } = useViewerStore();
  const { splitOrientation, isImagePreviewFullscreen } = useUiStore();
  const [splitRatio, setSplitRatio] = useState(33);
  const [isResizing, setIsResizing] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!isResizing || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      let pct: number;
      if (splitOrientation === 'vertical') {
        const relativeX = e.clientX - rect.left;
        pct = Math.min(70, Math.max(15, (relativeX / rect.width) * 100));
      } else {
        const relativeY = e.clientY - rect.top;
        pct = Math.min(70, Math.max(15, (relativeY / rect.height) * 100));
      }
      setSplitRatio(pct);
    },
    [isResizing, splitOrientation]
  );

  const handleMouseUp = useCallback(() => { setIsResizing(false); }, []);

  useEffect(() => {
    if (isResizing) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isResizing, handleMouseMove, handleMouseUp]);

  const ImageSection = (
    <div
      className="flex flex-col min-h-0 min-w-0 overflow-hidden shrink-0"
      style={
        isImagePreviewFullscreen
          ? { width: '100%', height: '100%', position: 'absolute', inset: 0, zIndex: 40 }
          : splitOrientation === 'vertical'
          ? { width: `${splitRatio}%`, height: '100%' }
          : { height: `${splitRatio}%` }
      }
    >
      {images.length === 0 ? (
        <div className="flex-1 p-3 flex flex-col justify-center">
          <ImageDropzone />
        </div>
      ) : (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <ImageGallery />
          <ImageComparisonViewer />
        </div>
      )}
    </div>
  );

  const Divider = (
    <div
      className={`bg-zinc-900 hover:bg-zinc-700 border-zinc-800 transition-colors z-20 shrink-0 flex items-center justify-center ${
        splitOrientation === 'vertical'
          ? 'w-1 h-full border-x cursor-col-resize'
          : 'h-1 w-full border-y cursor-row-resize'
      }`}
      onMouseDown={(e) => { e.preventDefault(); setIsResizing(true); }}
    >
      <div className={splitOrientation === 'vertical' ? 'h-8 w-px bg-zinc-700 rounded-full' : 'w-8 h-px bg-zinc-700 rounded-full'} />
    </div>
  );

  const activeImage = images.find((i) => i.id === selectedImageId) || images[0];
  const hasGeneratedModel = Boolean(
    activeImage &&
    (activeImage.glbPath || (result && result.imageId === activeImage.id && result.glbPath))
  );

  const ViewerSection = (
    <div
      className="flex-1 flex flex-col min-h-0 min-w-0 relative overflow-hidden bg-zinc-950"
      style={isViewerFullscreen ? { position: 'absolute', inset: 0, zIndex: 50 } : undefined}
    >
      {hasGeneratedModel ? (
        <>
          <ViewerTabs />
          <div className="relative flex-1 min-h-0 overflow-hidden">
            <ThreeCanvas />
            <ViewerControls />
            <ReliefControlPanel />
          </div>
        </>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center select-none bg-zinc-950">
          <div className="w-14 h-14 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-center mb-3 text-zinc-500 shadow-inner">
            <Box size={28} className="text-zinc-500" />
          </div>
          <h2 className="text-sm font-semibold text-zinc-200 tracking-tight font-mono">
            Generate to render the model
          </h2>
          <p className="text-xs text-zinc-500 mt-1 max-w-xs leading-relaxed font-mono">
            Click the Generate button in the toolbar above to run AI depth estimation and reconstruct the 3D model.
          </p>
        </div>
      )}
    </div>
  );

  return (
    <main
      ref={containerRef}
      className={`flex-1 min-w-0 min-h-0 bg-zinc-950 select-none overflow-hidden relative ${
        splitOrientation === 'vertical' ? 'flex flex-row' : 'flex flex-col'
      }`}
    >
      {!isViewerFullscreen && ImageSection}
      {!isViewerFullscreen && !isImagePreviewFullscreen && Divider}
      {!isImagePreviewFullscreen && ViewerSection}
    </main>
  );
};
