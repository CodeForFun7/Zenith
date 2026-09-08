import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useImageStore } from '../../stores/image.store';
import { useViewerStore } from '../../stores/viewer.store';
import { ImageDropzone } from '../image-input/ImageDropzone';
import { ImageGallery } from '../image-input/ImageGallery';
import { ImageComparisonViewer } from '../image-input/ImageComparisonViewer';
import { ViewerTabs } from '../viewer/ViewerTabs';
import { ThreeCanvas } from '../viewer/ThreeCanvas';
import { ViewerControls } from '../viewer/ViewerControls';
import { ReliefControlPanel } from '../viewer/ReliefControlPanel';

export const MainWorkspace: React.FC = () => {
  const { images } = useImageStore();
  const { isFullscreen } = useViewerStore();
  // Reduced default from 48% → 33% for a smaller image panel
  const [splitRatio, setSplitRatio] = useState(33);
  const [isResizing, setIsResizing] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!isResizing || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const relativeY = e.clientY - rect.top;
      const pct = Math.min(70, Math.max(15, (relativeY / rect.height) * 100));
      setSplitRatio(pct);
    },
    [isResizing]
  );

  const handleMouseUp = useCallback(() => {
    setIsResizing(false);
  }, []);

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

  return (
    <main
      ref={containerRef}
      className="flex-1 flex flex-col min-w-0 min-h-0 bg-zinc-950 select-none overflow-hidden relative"
    >
      {/* Upper Section: Image Input / Preview Area — reduced height */}
      {!isFullscreen && (
        <div
          className="flex flex-col min-h-0 overflow-hidden shrink-0"
          style={{ height: `${splitRatio}%` }}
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
      )}

      {/* Horizontal Draggable Divider */}
      {!isFullscreen && (
        <div
          className="h-1 bg-zinc-900 hover:bg-zinc-700 border-y border-zinc-800 cursor-row-resize flex items-center justify-center transition-colors z-20 shrink-0"
          onMouseDown={(e) => {
            e.preventDefault();
            setIsResizing(true);
          }}
        >
          <div className="w-8 h-px bg-zinc-700 rounded-full" />
        </div>
      )}

      {/* Lower Section: 3D Output / Viewer Workspace */}
      <div
        className="flex-1 flex flex-col min-h-0 relative overflow-hidden bg-zinc-950"
        style={isFullscreen ? { height: '100%' } : undefined}
      >
        <ViewerTabs />

        {/* 3D Canvas & Overlays */}
        <div className="relative flex-1 min-h-0 overflow-hidden">
          <ThreeCanvas />
          <ViewerControls />
          <ReliefControlPanel />
        </div>
      </div>
      {/* BatchQueueBar removed per user request */}
    </main>
  );
};
