import React, { useState } from 'react';
import { useImageStore } from '../../stores/image.store';
import { useUiStore } from '../../stores/ui.store';
import { useGenerationStore } from '../../stores/generation.store';
import { GenerateButton } from '../generation/GenerateButton';
import { ZoomIn, ZoomOut, RotateCcw, Layers, Maximize, Minimize } from 'lucide-react';

interface PanelState {
  zoom: number;
  isFullscreen: boolean;
}

const DEFAULT_PANEL: PanelState = { zoom: 100, isFullscreen: false };

const ImagePanel: React.FC<{
  src: string;
  label: string;
  state: PanelState;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomReset: () => void;
  onToggleFullscreen: () => void;
  showFullscreenButton?: boolean;
}> = ({
  src,
  label,
  state,
  onZoomIn,
  onZoomOut,
  onZoomReset,
  onToggleFullscreen,
  showFullscreenButton = true,
}) => {
  return (
    <div className="relative flex-1 w-full h-full flex flex-col min-h-0 min-w-0 bg-[#07080b] border-zinc-800 overflow-hidden select-none">
      {/* Label */}
      <div className="absolute top-3 left-3 z-10 px-2 py-0.5 rounded bg-black/60 border border-zinc-700/50 backdrop-blur-sm text-[10px] uppercase font-mono tracking-wider text-zinc-300 pointer-events-none">
        {label}
      </div>
      {/* Fullscreen button */}
      {showFullscreenButton && (
        <button
          onClick={onToggleFullscreen}
          className="absolute top-2 right-2 z-10 p-1.5 rounded bg-zinc-900/80 border border-zinc-700 text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
          title={state.isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
        >
          {state.isFullscreen ? <Minimize size={13} /> : <Maximize size={13} />}
        </button>
      )}
      {/* Image */}
      <div className="flex-1 w-full h-full flex items-center justify-center p-4 overflow-hidden">
        <img
          src={src}
          alt={label}
          className="max-h-full max-w-full object-contain pointer-events-none select-none"
          style={{ transform: `scale(${state.zoom / 100})`, transition: 'transform 0.15s ease-out' }}
        />
      </div>
      {/* Zoom controls */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1 px-2 py-1 rounded bg-zinc-950/90 backdrop-blur-sm border border-zinc-800">
        <button onClick={onZoomOut} className="p-1 rounded text-zinc-400 hover:text-white hover:bg-zinc-800" title="Zoom out">
          <ZoomOut size={11} />
        </button>
        <span className="font-mono text-[10px] text-zinc-300 px-1 tabular-nums w-10 text-center">{state.zoom}%</span>
        <button onClick={onZoomIn} className="p-1 rounded text-zinc-400 hover:text-white hover:bg-zinc-800" title="Zoom in">
          <ZoomIn size={11} />
        </button>
        <button onClick={onZoomReset} className="p-1 rounded text-zinc-400 hover:text-white hover:bg-zinc-800" title="Reset zoom">
          <RotateCcw size={10} />
        </button>
      </div>
    </div>
  );
};

export const ImageComparisonViewer: React.FC = () => {
  const { images, selectedImageId } = useImageStore();
  const { imagePreviewMode, splitOrientation, isImagePreviewFullscreen, toggleImagePreviewFullscreen } = useUiStore();
  const { result } = useGenerationStore();
  const [opticalState, setOpticalState] = useState<PanelState>(DEFAULT_PANEL);
  const [depthState, setDepthState] = useState<PanelState>(DEFAULT_PANEL);

  const activeImage = images.find((i) => i.id === selectedImageId) || images[0];
  if (!activeImage) return null;

  const depthUrl = activeImage.depthUrl || (result?.imageId === activeImage.id ? result.depthMapUrl : undefined);
  const hasDepthMap = Boolean(depthUrl);

  const clampZoom = (z: number) => Math.min(400, Math.max(25, z));

  const opticalActions = {
    onZoomIn: () => setOpticalState((s) => ({ ...s, zoom: clampZoom(s.zoom + 25) })),
    onZoomOut: () => setOpticalState((s) => ({ ...s, zoom: clampZoom(s.zoom - 25) })),
    onZoomReset: () => setOpticalState((s) => ({ ...s, zoom: 100 })),
    onToggleFullscreen: () => setOpticalState((s) => ({ ...s, isFullscreen: !s.isFullscreen })),
  };

  const depthActions = {
    onZoomIn: () => setDepthState((s) => ({ ...s, zoom: clampZoom(s.zoom + 25) })),
    onZoomOut: () => setDepthState((s) => ({ ...s, zoom: clampZoom(s.zoom - 25) })),
    onZoomReset: () => setDepthState((s) => ({ ...s, zoom: 100 })),
    onToggleFullscreen: () => setDepthState((s) => ({ ...s, isFullscreen: !s.isFullscreen })),
  };

  const isVerticalSplit = splitOrientation === 'vertical';
  const isOpticalFullscreen = opticalState.isFullscreen;
  const isDepthFullscreen = depthState.isFullscreen;
  const isAnyFullscreen = isOpticalFullscreen || isDepthFullscreen;

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-zinc-950 select-none overflow-hidden relative">
      {/* Toolbar */}
      <div className="h-9 px-3 bg-zinc-950 border-b border-zinc-800 flex items-center justify-between shrink-0 text-xs text-zinc-300">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-zinc-900 border border-zinc-800 text-zinc-300">
            <Layers size={12} className="text-zinc-500" />
            <span className="font-medium text-xs truncate max-w-50">{activeImage.name}</span>
          </div>
          <div className="h-4 w-px bg-zinc-800" />
          {/* Full screen preview toggle placed on the panel right before the pixel dimensions */}
          <button
            onClick={toggleImagePreviewFullscreen}
            className={`p-1.5 rounded flex items-center justify-center transition-colors ${
              isImagePreviewFullscreen
                ? 'bg-zinc-800 text-white border border-zinc-600'
                : 'text-zinc-400 hover:text-white hover:bg-zinc-800 border border-zinc-800/80 bg-zinc-900/60'
            }`}
            title={isImagePreviewFullscreen ? 'Exit full screen preview' : 'Full screen preview'}
          >
            {isImagePreviewFullscreen ? <Minimize size={13} /> : <Maximize size={13} />}
          </button>
          <div className="flex items-center gap-2 font-mono text-[10px] text-zinc-500">
            <span>{activeImage.width} × {activeImage.height}px</span>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <GenerateButton />
        </div>
      </div>

      {/* Canvas: Only show original image if depth map has not been generated yet */}
      {!hasDepthMap ? (
        <div className="flex-1 w-full h-full flex min-h-0 min-w-0 relative overflow-hidden">
          <ImagePanel
            src={activeImage.url}
            label="Original Optical"
            state={opticalState}
            showFullscreenButton={false}
            {...opticalActions}
          />
        </div>
      ) : (
        /* Split window when depth map has been generated */
        <div
          className={`flex-1 w-full h-full flex min-h-0 min-w-0 relative overflow-hidden ${
            isAnyFullscreen ? 'flex-col' : isVerticalSplit ? 'flex-col' : 'flex-row'
          }`}
        >
          {isOpticalFullscreen ? (
            <ImagePanel
              src={activeImage.url}
              label="Original Optical"
              state={opticalState}
              {...opticalActions}
            />
          ) : isDepthFullscreen ? (
            <ImagePanel
              src={depthUrl!}
              label="Depth Map"
              state={depthState}
              {...depthActions}
            />
          ) : (
            <>
              {(imagePreviewMode === 'split' || imagePreviewMode === 'original') && (
                <ImagePanel
                  src={activeImage.url}
                  label="Original Optical"
                  state={opticalState}
                  {...opticalActions}
                />
              )}
              {imagePreviewMode === 'split' && (
                <div
                  className={
                    isVerticalSplit
                      ? 'h-px w-full bg-zinc-800 shrink-0'
                      : 'w-px h-full bg-zinc-800 shrink-0'
                  }
                />
              )}
              {(imagePreviewMode === 'split' || imagePreviewMode === 'depth') && (
                <ImagePanel
                  src={depthUrl!}
                  label="Depth Map"
                  state={depthState}
                  {...depthActions}
                />
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
