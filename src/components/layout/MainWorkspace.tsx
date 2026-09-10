import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useImageStore } from '../../stores/image.store';
import { useViewerStore } from '../../stores/viewer.store';
import { useUiStore } from '../../stores/ui.store';
import { useGenerationStore } from '../../stores/generation.store';
import { ImageDropzone } from '../image-input/ImageDropzone';
import { ImageGallery } from '../image-input/ImageGallery';
import { ImageComparisonViewer } from '../image-input/ImageComparisonViewer';
import { ViewerTabs } from '../viewer/ViewerTabs';
import { ThreeCanvas } from '../viewer/ThreeCanvas';
import { ViewerControls } from '../viewer/ViewerControls';
import { ReliefControlPanel } from '../viewer/ReliefControlPanel';
import { DepthMapViewer } from '../viewers/DepthMapViewer';
import { TerrainViewer } from '../viewers/TerrainViewer';
import { PointCloudViewer } from '../viewers/PointCloudViewer';
import { RotateCcw, Box, Sparkles } from 'lucide-react';

type ResultTab = 'glb' | 'ply';

export const MainWorkspace: React.FC = () => {
  const { images } = useImageStore();
  const { isFullscreen } = useViewerStore();
  const { splitOrientation } = useUiStore();
  const { result, resetResult } = useGenerationStore();
  const [splitRatio, setSplitRatio] = useState(33);
  const [isResizing, setIsResizing] = useState(false);
  const [resultTab, setResultTab] = useState<ResultTab>('glb');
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
      style={splitOrientation === 'vertical'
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

  // ------------------------------------------------------------------ //
  // Result area — shown when generation is complete
  // ------------------------------------------------------------------ //
  const ResultSection = result ? (
    <div className="flex-1 flex flex-col min-h-0 min-w-0 bg-zinc-950">
      {/* Result header */}
      <div className="h-9 px-3 bg-zinc-950 border-b border-zinc-800 flex items-center justify-between shrink-0 select-none">
        <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider">Generation Output</span>
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono text-zinc-600">{result.durationSeconds.toFixed(1)}s</span>
          <button
            onClick={resetResult}
            className="flex items-center gap-1 text-[10px] font-mono text-zinc-600 hover:text-zinc-300 px-1.5 py-0.5 rounded hover:bg-zinc-800 transition-colors"
            title="Clear results"
          >
            <RotateCcw size={10} />
            Clear
          </button>
        </div>
      </div>

      {/* Upper half — Depth Map */}
      <div className="flex flex-col border-b border-zinc-800" style={{ height: '45%' }}>
        <div className="px-3 py-1 bg-zinc-900/60 border-b border-zinc-800/60 flex items-center shrink-0">
          <span className="text-[9px] font-mono text-zinc-500 uppercase tracking-widest">Depth Map</span>
        </div>
        <DepthMapViewer depthPngPath={result.depthPngPath || null} />
      </div>

      {/* Lower half — 3D Render / Point Cloud tabs */}
      <div className="flex flex-col flex-1 min-h-0">
        <div className="px-2 py-1 bg-zinc-900/60 border-b border-zinc-800/60 flex items-center gap-1 shrink-0">
          <span className="text-[9px] font-mono text-zinc-500 uppercase tracking-widest mr-2">Render</span>
          <button
            onClick={() => setResultTab('glb')}
            className={`flex items-center gap-1 h-6 px-2 rounded text-[10px] font-mono transition-colors ${
              resultTab === 'glb'
                ? 'bg-zinc-800 text-white border border-zinc-600'
                : 'text-zinc-500 hover:text-zinc-300 hover:bg-zinc-900 border border-transparent'
            }`}
          >
            <Box size={10} />
            3D Model
          </button>
          <button
            onClick={() => setResultTab('ply')}
            className={`flex items-center gap-1 h-6 px-2 rounded text-[10px] font-mono transition-colors ${
              resultTab === 'ply'
                ? 'bg-zinc-800 text-white border border-zinc-600'
                : 'text-zinc-500 hover:text-zinc-300 hover:bg-zinc-900 border border-transparent'
            }`}
          >
            <Sparkles size={10} />
            Point Cloud
          </button>
        </div>

        {resultTab === 'glb' ? (
          <TerrainViewer glbPath={result.glbPath || null} />
        ) : (
          <PointCloudViewer plyPath={result.plyPath || null} />
        )}
      </div>
    </div>
  ) : null;

  // ------------------------------------------------------------------ //
  // Standard viewer section (no result or result cleared)
  // ------------------------------------------------------------------ //
  const ViewerSection = (
    <div
      className="flex-1 flex flex-col min-h-0 min-w-0 relative overflow-hidden bg-zinc-950"
      style={isFullscreen ? { position: 'absolute', inset: 0, zIndex: 50 } : undefined}
    >
      {result ? (
        ResultSection
      ) : (
        <>
          <ViewerTabs />
          <div className="relative flex-1 min-h-0 overflow-hidden">
            <ThreeCanvas />
            <ViewerControls />
            <ReliefControlPanel />
          </div>
        </>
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
      {!isFullscreen && ImageSection}
      {!isFullscreen && Divider}
      {ViewerSection}
    </main>
  );
};
