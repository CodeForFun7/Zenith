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

const MIN_IMAGE_WIDTH_PX = 445;
const MIN_IMAGE_HEIGHT_PX = 240;
const MIN_VIEWER_WIDTH_PX = 280;
const MIN_VIEWER_HEIGHT_PX = 200;

export const MainWorkspace: React.FC = () => {
  const { images, selectedImageId } = useImageStore();
  const { result } = useGenerationStore();
  const { isFullscreen: isViewerFullscreen } = useViewerStore();
  const { splitOrientation, isImagePreviewFullscreen } = useUiStore();
  const [splitRatio, setSplitRatio] = useState(37);
  const [isResizing, setIsResizing] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!isResizing || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      let pct: number;
      if (splitOrientation === 'vertical') {
        const relativeX = e.clientX - rect.left;
        const minX = Math.min(MIN_IMAGE_WIDTH_PX, Math.max(100, rect.width - MIN_VIEWER_WIDTH_PX));
        const maxX = Math.max(minX, rect.width - MIN_VIEWER_WIDTH_PX);
        const clampedX = Math.max(minX, Math.min(maxX, relativeX));
        pct = (clampedX / rect.width) * 100;
      } else {
        const relativeY = e.clientY - rect.top;
        const minY = Math.min(MIN_IMAGE_HEIGHT_PX, Math.max(100, rect.height - MIN_VIEWER_HEIGHT_PX));
        const maxY = Math.max(minY, rect.height - MIN_VIEWER_HEIGHT_PX);
        const clampedY = Math.max(minY, Math.min(maxY, relativeY));
        pct = (clampedY / rect.height) * 100;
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

  const showDivider = !isViewerFullscreen && !isImagePreviewFullscreen;

  const ImageSection = (
    <div
      key="image-section"
      className="flex flex-col min-h-0 min-w-0 overflow-hidden shrink-0"
      style={
        isImagePreviewFullscreen
          ? { width: '100%', height: '100%', position: 'absolute', inset: 0, zIndex: 30 }
          : isViewerFullscreen
          ? { visibility: 'hidden', pointerEvents: 'none', position: 'absolute' }
          : splitOrientation === 'vertical'
          ? {
              width: `${splitRatio}%`,
              minWidth: `${MIN_IMAGE_WIDTH_PX}px`,
              maxWidth: `calc(100% - ${MIN_VIEWER_WIDTH_PX}px)`,
              height: '100%',
            }
          : {
              height: `${splitRatio}%`,
              minHeight: `${MIN_IMAGE_HEIGHT_PX}px`,
              maxHeight: `calc(100% - ${MIN_VIEWER_HEIGHT_PX}px)`,
              width: '100%',
            }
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
      key="divider"
      className={`bg-zinc-900 hover:bg-zinc-700 border-zinc-800 transition-colors z-20 shrink-0 flex items-center justify-center ${
        !showDivider
          ? 'hidden'
          : splitOrientation === 'vertical'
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
      key="viewer-section"
      className="flex-1 flex flex-col min-h-0 min-w-0 relative overflow-hidden bg-zinc-950"
      style={
        isViewerFullscreen
          ? { position: 'absolute', inset: 0, zIndex: 30 }
          : isImagePreviewFullscreen
          ? { visibility: 'hidden', pointerEvents: 'none' }
          : undefined
      }
    >
      {hasGeneratedModel ? (
        <>
          <ViewerTabs />
          <div className="relative flex-1 min-h-0 overflow-hidden">
            <ThreeCanvas />
            <ViewerControls />
          </div>
        </>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center select-none bg-zinc-950">
          <div className="w-14 h-14 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-center mb-3 text-zinc-500 shadow-inner">
            <Box size={28} className="text-zinc-500" />
          </div>
          <h2 className="text-sm font-semibold text-zinc-200 tracking-tight">
            Generate to render the model
          </h2>
          <p className="text-xs text-zinc-500 mt-1 max-w-xs leading-relaxed">
            Click the Generate button in the toolbar above to run AI depth estimation and reconstruct the 3D model.
          </p>
        </div>
      )}
    </div>
  );

  return (
    <main
      ref={containerRef}
      className={`flex-1 min-w-0 min-h-0 bg-zinc-950 select-none overflow-hidden relative z-0 ${
        splitOrientation === 'vertical' ? 'flex flex-row' : 'flex flex-col'
      }`}
    >
      {ImageSection}
      {Divider}
      {ViewerSection}
    </main>
  );
};
