import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useImageStore } from '../../stores/image.store';
import { useGenerationStore } from '../../stores/generation.store';
import { GenerateButton } from '../generation/GenerateButton';
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Clock,
  Layers,
} from 'lucide-react';

export const ImageComparisonViewer: React.FC = () => {
  const { images, selectedImageId, comparisonState, updateComparisonState } = useImageStore();
  const { result } = useGenerationStore();
  const [isDraggingSlider, setIsDraggingSlider] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const activeImage = images.find((i) => i.id === selectedImageId) || images[0];

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!isDraggingSlider || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const pct = Math.min(100, Math.max(0, (x / rect.width) * 100));
      updateComparisonState({ splitPosition: pct });
    },
    [isDraggingSlider, updateComparisonState]
  );

  const handleMouseUp = useCallback(() => {
    setIsDraggingSlider(false);
  }, []);

  useEffect(() => {
    if (isDraggingSlider) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDraggingSlider, handleMouseMove, handleMouseUp]);

  if (!activeImage) return null;

  const depthSrc = activeImage.depthUrl || activeImage.url;
  const splitPos = comparisonState.splitPosition;

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-zinc-950 select-none overflow-hidden relative">
      {/* Top Inspection Toolbar */}
      <div className="h-9 px-3 bg-zinc-950 border-b border-zinc-800 flex items-center justify-between shrink-0 text-xs text-zinc-300">
        {/* Left: Active File Tab & Quick Tools */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-zinc-900 border border-zinc-800 text-zinc-300">
            <Layers size={12} className="text-zinc-500" />
            <span className="font-medium text-xs truncate max-w-[200px]">{activeImage.name}</span>
          </div>

          <div className="h-4 w-px bg-zinc-800" />

          {/* Zoom & View Actions */}
          <div className="flex items-center gap-1">
            <button
              onClick={() => updateComparisonState({ zoomLevel: Math.max(25, comparisonState.zoomLevel - 25) })}
              className="p-1 rounded text-zinc-400 hover:text-white hover:bg-zinc-800"
              title="Zoom out"
            >
              <ZoomOut size={13} />
            </button>
            <span className="font-mono text-[11px] text-zinc-300 px-1">{comparisonState.zoomLevel}%</span>
            <button
              onClick={() => updateComparisonState({ zoomLevel: Math.min(400, comparisonState.zoomLevel + 25) })}
              className="p-1 rounded text-zinc-400 hover:text-white hover:bg-zinc-800"
              title="Zoom in"
            >
              <ZoomIn size={13} />
            </button>
            <button
              onClick={() => updateComparisonState({ zoomLevel: 100, panOffset: { x: 0, y: 0 } })}
              className="p-1 rounded text-zinc-400 hover:text-white hover:bg-zinc-800"
              title="Reset Zoom"
            >
              <RotateCcw size={12} />
            </button>
          </div>

          <div className="h-4 w-px bg-zinc-800" />

          {/* Metadata badges */}
          <div className="flex items-center gap-2 font-mono text-[10px] text-zinc-500">
            <span>
              {activeImage.width} × {activeImage.height}px
            </span>
            <span>·</span>
            <span className="flex items-center gap-1 text-zinc-500">
              <Clock size={11} /> {result ? `${result.durationSeconds}s` : '—'}
            </span>
          </div>
        </div>

        {/* Right: Primary Generate Button (Top-Right of Image Area) */}
        <div className="flex items-center gap-3">
          <GenerateButton />
        </div>
      </div>

      {/* Main Split Image Comparison Canvas */}
      <div
        ref={containerRef}
        className="relative flex-1 min-h-0 bg-[#07080b] overflow-hidden flex items-center justify-center cursor-default"
      >
        {/* Underneath Layer: Depth Map (Right side view) */}
        <div className="absolute inset-0 flex items-center justify-center p-4">
          <img
            src={depthSrc}
            alt="Depth Map"
            className="max-h-full max-w-full object-contain pointer-events-none filter contrast-125"
            style={{
              transform: `scale(${comparisonState.zoomLevel / 100})`,
              transition: isDraggingSlider ? 'none' : 'transform 0.15s ease-out',
            }}
          />
          <div className="absolute top-3 right-4 px-2 py-0.5 rounded bg-black/60 border border-zinc-700/50 backdrop-blur-sm text-[10px] uppercase font-mono tracking-wider text-zinc-300 pointer-events-none">
            Depth Map
          </div>
        </div>

        {/* Clipped Top Layer: Original Satellite Imagery (Left side view) */}
        <div
          className="absolute inset-0 flex items-center justify-center p-4 overflow-hidden"
          style={{ clipPath: `polygon(0 0, ${splitPos}% 0, ${splitPos}% 100%, 0 100%)` }}
        >
          <img
            src={activeImage.url}
            alt="Original Satellite"
            className="max-h-full max-w-full object-contain pointer-events-none"
            style={{
              transform: `scale(${comparisonState.zoomLevel / 100})`,
              transition: isDraggingSlider ? 'none' : 'transform 0.15s ease-out',
            }}
          />
          <div className="absolute top-3 left-4 px-2 py-0.5 rounded bg-black/60 border border-zinc-700/50 backdrop-blur-sm text-[10px] uppercase font-mono tracking-wider text-zinc-300 pointer-events-none">
            Original Optical
          </div>
        </div>

        {/* Draggable Vertical Split Handle */}
        <div
          className="absolute top-0 bottom-0 z-20 cursor-ew-resize flex items-center justify-center"
          style={{ left: `${splitPos}%`, transform: 'translateX(-50%)' }}
          onMouseDown={(e) => {
            e.preventDefault();
            setIsDraggingSlider(true);
          }}
        >
          {/* Vertical line */}
          <div className="w-0.5 h-full bg-zinc-300/80 shadow-[0_0_8px_rgba(255,255,255,0.4)]" />

          {/* Circular grab knob (<>) */}
          <div className="absolute w-7 h-7 rounded-full bg-[#1b202d] border border-zinc-300/80 shadow-xl flex items-center justify-center text-[10px] text-zinc-200 font-mono select-none">
            ⯇⯈
          </div>
        </div>
      </div>
    </div>
  );
};
