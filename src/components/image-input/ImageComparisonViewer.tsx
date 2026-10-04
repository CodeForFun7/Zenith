import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useImageStore } from '../../stores/image.store';
import { useUiStore } from '../../stores/ui.store';
import { useGenerationStore } from '../../stores/generation.store';
import { GenerateButton } from '../generation/GenerateButton';
import { ZoomIn, ZoomOut, RotateCcw, Layers, Maximize, Minimize, Maximize2, Minimize2 } from 'lucide-react';

interface PanelState {
  zoom: number;
  pan: { x: number; y: number };
  isFullscreen: boolean;
}

const DEFAULT_PANEL: PanelState = { zoom: 100, pan: { x: 0, y: 0 }, isFullscreen: false };

const clampZoom = (z: number) => Math.min(500, Math.max(25, z));

interface ImagePanelProps {
  src: string;
  label: string;
  state: PanelState;
  onChange: (patch: Partial<PanelState>) => void;
  showFullscreenButton?: boolean;
}

const ImagePanel: React.FC<ImagePanelProps> = ({
  src,
  label,
  state,
  onChange,
  showFullscreenButton = true,
}) => {
  const { isImagePreviewFullscreen } = useUiStore();
  const viewportRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const [, setImgLoaded] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isInteracting, setIsInteracting] = useState(false);

  const stateRef = useRef(state);
  stateRef.current = state;

  const isDraggingRef = useRef(false);
  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const startPanRef = useRef({ x: 0, y: 0 });
  const wheelTimeoutRef = useRef<any>(null);

  // Calculates unscaled base dimensions of the image inside the viewport
  const getBaseDimensions = (customVpWidth?: number, customVpHeight?: number) => {
    const vp = viewportRef.current;
    const img = imgRef.current;
    const vpW = customVpWidth ?? (vp ? vp.clientWidth : 0);
    const vpH = customVpHeight ?? (vp ? vp.clientHeight : 0);

    if (vpW <= 0 || vpH <= 0) {
      return { baseWidth: 0, baseHeight: 0 };
    }

    if (img && img.naturalWidth && img.naturalHeight) {
      // Container has p-4 (16px padding on each side)
      const availW = Math.max(0, vpW - 32);
      const availH = Math.max(0, vpH - 32);
      const aspect = img.naturalWidth / img.naturalHeight;
      let w = availW;
      let h = availW / aspect;
      if (h > availH) {
        h = availH;
        w = availH * aspect;
      }
      return { baseWidth: w, baseHeight: h };
    }

    if (img && img.offsetWidth > 0 && img.offsetHeight > 0) {
      return { baseWidth: img.offsetWidth, baseHeight: img.offsetHeight };
    }

    return { baseWidth: 0, baseHeight: 0 };
  };

  // Computes whether image overflows viewport and the exact pan bounds
  const getPanBounds = (zoom: number, customVpWidth?: number, customVpHeight?: number) => {
    const vp = viewportRef.current;
    const vpW = customVpWidth ?? (vp ? vp.clientWidth : 0);
    const vpH = customVpHeight ?? (vp ? vp.clientHeight : 0);

    if (vpW <= 0 || vpH <= 0) {
      return { canDrag: false, canPanX: false, canPanY: false, minX: 0, maxX: 0, minY: 0, maxY: 0 };
    }

    const { baseWidth, baseHeight } = getBaseDimensions(vpW, vpH);
    if (baseWidth === 0 || baseHeight === 0) {
      return { canDrag: false, canPanX: false, canPanY: false, minX: 0, maxX: 0, minY: 0, maxY: 0 };
    }

    const S = zoom / 100;
    const wImg = baseWidth * S;
    const hImg = baseHeight * S;

    const canPanX = wImg > vpW;
    const canPanY = hImg > vpH;
    const canDrag = canPanX || canPanY;

    // A bit of extra margin (40px) to see past the edge of the image
    const EXTRA_MARGIN = 40;

    const maxX = canPanX ? Math.round((wImg - vpW) / 2 + EXTRA_MARGIN) : 0;
    const minX = -maxX;
    const maxY = canPanY ? Math.round((hImg - vpH) / 2 + EXTRA_MARGIN) : 0;
    const minY = -maxY;

    return { canDrag, canPanX, canPanY, minX, maxX, minY, maxY };
  };

  // Helper to re-clamp pan when viewport dimensions or fullscreen state change
  const clampPanToBounds = useCallback((vpWidth?: number, vpHeight?: number) => {
    const currentZoom = stateRef.current.zoom;
    const currentPan = stateRef.current.pan;

    const { canDrag: willCanDrag, minX, maxX, minY, maxY } = getPanBounds(currentZoom, vpWidth, vpHeight);

    if (!willCanDrag) {
      if (currentPan.x !== 0 || currentPan.y !== 0) {
        onChange({ pan: { x: 0, y: 0 } });
      }
    } else {
      const clampedX = Math.max(minX, Math.min(maxX, currentPan.x));
      const clampedY = Math.max(minY, Math.min(maxY, currentPan.y));

      if (clampedX !== currentPan.x || clampedY !== currentPan.y) {
        onChange({ pan: { x: clampedX, y: clampedY } });
      }
    }
  }, [onChange]);

  // Monitor viewport resizing (fullscreen toggle, window resize, split ratio change)
  // and re-clamp pan so the image is immediately visible and never lost off-screen!
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          clampPanToBounds(el.clientWidth, el.clientHeight);
        }
      }
    });

    ro.observe(el);
    return () => ro.disconnect();
  }, [clampPanToBounds]);

  // Also immediately re-clamp on fullscreen toggle change
  useEffect(() => {
    clampPanToBounds();
    const frameId = requestAnimationFrame(() => {
      clampPanToBounds();
    });
    return () => cancelAnimationFrame(frameId);
  }, [isImagePreviewFullscreen, state.isFullscreen, clampPanToBounds]);

  // Wheel zoom centered on cursor with boundary clamping
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const oldZoom = stateRef.current.zoom;
      const currentPan = stateRef.current.pan;

      // Wheel delta: zoom in when scrolling up (deltaY < 0), zoom out when scrolling down (deltaY > 0)
      const zoomFactor = Math.exp(-e.deltaY * 0.0018);
      let targetZoom = Math.round(oldZoom * zoomFactor);
      if (targetZoom === oldZoom) {
        targetZoom = e.deltaY < 0 ? oldZoom + 1 : oldZoom - 1;
      }
      const newZoom = clampZoom(targetZoom);
      if (newZoom === oldZoom) return;

      const rect = el.getBoundingClientRect();
      const cursorX = e.clientX - rect.left - rect.width / 2;
      const cursorY = e.clientY - rect.top - rect.height / 2;

      // Focus zoom around cursor position
      let newPanX = cursorX - (cursorX - currentPan.x) * (newZoom / oldZoom);
      let newPanY = cursorY - (cursorY - currentPan.y) * (newZoom / oldZoom);

      const { canDrag: willCanDrag, minX, maxX, minY, maxY } = getPanBounds(newZoom);

      if (!willCanDrag) {
        newPanX = 0;
        newPanY = 0;
      } else {
        newPanX = Math.max(minX, Math.min(maxX, newPanX));
        newPanY = Math.max(minY, Math.min(maxY, newPanY));
      }

      setIsInteracting(true);
      onChange({ zoom: newZoom, pan: { x: newPanX, y: newPanY } });
      clearTimeout(wheelTimeoutRef.current);
      wheelTimeoutRef.current = setTimeout(() => setIsInteracting(false), 150);
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleWheel);
      clearTimeout(wheelTimeoutRef.current);
    };
  }, [onChange]);

  // Left-click and drag to pan (only enabled when image exceeds boundaries)
  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button')) return;

    const { canDrag } = getPanBounds(stateRef.current.zoom);
    if (!canDrag) return;

    e.preventDefault();
    isDraggingRef.current = true;
    startXRef.current = e.clientX;
    startYRef.current = e.clientY;
    startPanRef.current = { ...stateRef.current.pan };
    setIsDragging(true);
    setIsInteracting(true);

    const handleMouseMove = (ev: MouseEvent) => {
      if (!isDraggingRef.current) return;
      const dx = ev.clientX - startXRef.current;
      const dy = ev.clientY - startYRef.current;

      const { minX, maxX, minY, maxY } = getPanBounds(stateRef.current.zoom);

      const newPanX = Math.max(minX, Math.min(maxX, startPanRef.current.x + dx));
      const newPanY = Math.max(minY, Math.min(maxY, startPanRef.current.y + dy));

      onChange({
        pan: {
          x: newPanX,
          y: newPanY,
        },
      });
    };

    const handleMouseUp = () => {
      isDraggingRef.current = false;
      setIsDragging(false);
      setIsInteracting(false);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  const handleZoomIn = () => {
    const newZoom = clampZoom(state.zoom + 25);
    const { canDrag: willCanDrag, minX, maxX, minY, maxY } = getPanBounds(newZoom);
    const newPanX = willCanDrag ? Math.max(minX, Math.min(maxX, state.pan.x)) : 0;
    const newPanY = willCanDrag ? Math.max(minY, Math.min(maxY, state.pan.y)) : 0;
    onChange({ zoom: newZoom, pan: { x: newPanX, y: newPanY } });
  };

  const handleZoomOut = () => {
    const newZoom = clampZoom(state.zoom - 25);
    const { canDrag: willCanDrag, minX, maxX, minY, maxY } = getPanBounds(newZoom);
    const newPanX = willCanDrag ? Math.max(minX, Math.min(maxX, state.pan.x)) : 0;
    const newPanY = willCanDrag ? Math.max(minY, Math.min(maxY, state.pan.y)) : 0;
    onChange({ zoom: newZoom, pan: { x: newPanX, y: newPanY } });
  };

  const handleZoomReset = () => {
    onChange({ zoom: 100, pan: { x: 0, y: 0 } });
  };

  const handleToggleFullscreen = () => {
    onChange({ isFullscreen: !state.isFullscreen });
  };

  const { canDrag } = getPanBounds(state.zoom);
  const cursorClass = isDragging
    ? 'cursor-grabbing'
    : canDrag
    ? 'cursor-grab'
    : 'cursor-default';

  return (
    <div className="relative flex-1 w-full h-full flex flex-col min-h-0 min-w-0 bg-[#07080b] border-zinc-800 overflow-hidden select-none">
      {/* Label */}
      <div className="absolute top-3 left-3 z-10 px-2 py-0.5 rounded bg-black/60 border border-zinc-700/50 backdrop-blur-sm text-[10px] uppercase tracking-wider text-zinc-300 pointer-events-none">
        {label}
      </div>
      {/* Fullscreen button */}
      {showFullscreenButton && (
        <button
          onClick={handleToggleFullscreen}
          className="absolute top-2 right-2 z-10 p-1.5 rounded bg-zinc-900/80 border border-zinc-700 text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
          title={state.isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
        >
          {state.isFullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
        </button>
      )}
      {/* Image Viewport */}
      <div
        ref={viewportRef}
        onMouseDown={handleMouseDown}
        className={`flex-1 w-full h-full flex items-center justify-center p-4 overflow-hidden ${cursorClass}`}
      >
        <img
          ref={imgRef}
          src={src}
          alt={label}
          onLoad={() => setImgLoaded(true)}
          className="max-h-full max-w-full object-contain pointer-events-none select-none"
          style={{
            transform: `translate(${state.pan.x}px, ${state.pan.y}px) scale(${state.zoom / 100})`,
            transformOrigin: 'center center',
            transition: isInteracting ? 'none' : 'transform 0.15s ease-out',
            willChange: 'transform',
          }}
          draggable={false}
        />
      </div>
      {/* Zoom controls */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1 px-2 py-1 rounded bg-zinc-950/90 backdrop-blur-sm border border-zinc-800 shadow-md">
        <button onClick={handleZoomOut} className="p-1 rounded text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer" title="Zoom out">
          <ZoomOut size={11} />
        </button>
        <span className="text-[10px] text-zinc-300 px-1 tabular-nums w-10 text-center">{state.zoom}%</span>
        <button onClick={handleZoomIn} className="p-1 rounded text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer" title="Zoom in">
          <ZoomIn size={11} />
        </button>
        <button onClick={handleZoomReset} className="p-1 rounded text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer" title="Reset zoom & pan">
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

  // Reset zoom & pan when active image changes
  useEffect(() => {
    setOpticalState(DEFAULT_PANEL);
    setDepthState(DEFAULT_PANEL);
  }, [selectedImageId]);

  const activeImage = images.find((i) => i.id === selectedImageId) || images[0];
  if (!activeImage) return null;

  const depthUrl = activeImage.depthUrl || (result?.imageId === activeImage.id ? result.depthMapUrl : undefined);
  const hasDepthMap = Boolean(depthUrl);

  const handleOpticalChange = (patch: Partial<PanelState>) => {
    setOpticalState((s) => ({ ...s, ...patch }));
  };

  const handleDepthChange = (patch: Partial<PanelState>) => {
    setDepthState((s) => ({ ...s, ...patch }));
  };

  const isVerticalSplit = splitOrientation === 'vertical';
  const isOpticalFullscreen = opticalState.isFullscreen;
  const isDepthFullscreen = depthState.isFullscreen;
  const isAnyFullscreen = isOpticalFullscreen || isDepthFullscreen;

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-zinc-950 select-none overflow-hidden relative">
      {/* Toolbar */}
      <div className="h-9 px-3 bg-zinc-950 border-b border-zinc-800 flex items-center justify-between gap-6 shrink-0 text-xs text-zinc-300 min-w-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="flex items-center gap-1.5 px-2 py-1 rounded bg-zinc-900 border border-zinc-800 text-zinc-300 min-w-0 max-w-48"
            title={activeImage.name}
          >
            <Layers size={12} className="text-zinc-500 shrink-0" />
            <span className="font-medium text-xs truncate">{activeImage.name}</span>
          </div>
          <div className="h-4 w-px bg-zinc-800 shrink-0" />
          {/* Full screen preview toggle placed on the panel right before the pixel dimensions */}
          <button
            onClick={toggleImagePreviewFullscreen}
            className={`p-1.5 rounded flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
              isImagePreviewFullscreen
                ? 'bg-zinc-800 text-white border border-zinc-600'
                : 'text-zinc-400 hover:text-white hover:bg-zinc-800 border border-zinc-800/80 bg-zinc-900/60'
            }`}
            title={isImagePreviewFullscreen ? 'Exit full screen preview' : 'Full screen preview'}
          >
            {isImagePreviewFullscreen ? <Minimize size={13} /> : <Maximize size={13} />}
          </button>
          <div className="flex items-center gap-2 text-[10px] text-zinc-500 tabular-nums shrink-0 whitespace-nowrap">
            <span>{activeImage.width} × {activeImage.height}px</span>
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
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
            onChange={handleOpticalChange}
            showFullscreenButton={false}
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
              onChange={handleOpticalChange}
            />
          ) : isDepthFullscreen ? (
            <ImagePanel
              src={depthUrl!}
              label="Depth Map"
              state={depthState}
              onChange={handleDepthChange}
            />
          ) : (
            <>
              {(imagePreviewMode === 'split' || imagePreviewMode === 'original') && (
                <ImagePanel
                  src={activeImage.url}
                  label="Original Optical"
                  state={opticalState}
                  onChange={handleOpticalChange}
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
                  onChange={handleDepthChange}
                />
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
