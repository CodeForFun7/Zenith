import React from 'react';
import { useViewerStore } from '../../stores/viewer.store';
import { useRendererStore } from '../../stores/renderer.store';
import { useUiStore } from '../../stores/ui.store';
import {
  RotateCcw,
  Grid,
  Box,
  Maximize,
  Minimize,
  CircleDot,
  Orbit,
  Compass,
  Footprints,
  Sliders,
} from 'lucide-react';
import { NavigationMode } from '../../types/viewer';

export const ViewerControls: React.FC = () => {
  const {
    settings,
    resetCamera,
    toggleGrid,
    toggleWireframe,
    isFullscreen,
    toggleFullscreen,
    setPointCloudSettings,
    setNavigationMode,
    setFlySpeed,
    setShadingMode,
    loadedFileType,
    loadedFilePath,
  } = useViewerStore();
  const { selectedFilePath } = useRendererStore();
  const { workspace } = useUiStore();

  const btnBase = 'p-1.5 rounded text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors flex items-center gap-1 text-[11px]';
  const btnActive = 'p-1.5 rounded text-sky-400 bg-zinc-800/90 font-medium transition-colors flex items-center gap-1 text-[11px] border border-sky-500/30';
  const divider = <div className="h-4 w-px bg-zinc-800 shrink-0" />;

  const activeExt = (loadedFilePath || selectedFilePath)?.split('.').pop()?.toLowerCase() ?? '';
  const isGlb = loadedFileType === 'glb' || activeExt === 'glb';
  const showPointSlider = workspace === 'renderer'
    ? (isGlb && settings.mode === 'pointcloud')
    : settings.mode === 'pointcloud';

  const navModes: { id: NavigationMode; label: string; icon: React.ReactNode; tooltip: string }[] = [
    { id: 'orbit', label: 'Orbit', icon: <Orbit size={13} />, tooltip: 'Orbit Mode (Inspect & Rotate)' },
    { id: 'fly', label: 'Fly', icon: <Compass size={13} />, tooltip: 'Flythrough Mode (WASD + Drag to Look)' },
    { id: 'street', label: 'Street', icon: <Footprints size={13} />, tooltip: 'Google Street View (Walk & Click-to-Move)' },
  ];

  return (
    <div className="absolute bottom-4 left-4 z-20 flex flex-col gap-1.5 select-none">
      {/* Navigation Helper Pill */}
      {(settings.navigationMode === 'fly' || settings.navigationMode === 'street') && (
        <div className="self-start px-2 py-0.5 rounded-full bg-zinc-950/85 backdrop-blur-md border border-sky-500/30 text-[10px] text-zinc-300 shadow-lg flex items-center gap-2">
          <span className="text-sky-400 font-semibold uppercase tracking-wider text-[9px]">
            {settings.navigationMode === 'street' ? 'Street View' : 'Flythrough'}
          </span>
          <span className="text-zinc-500">•</span>
          <span>WASD to move</span>
          <span className="text-zinc-500">•</span>
          <span>Drag to look 360°</span>
          <span className="text-zinc-500">•</span>
          <span className="text-sky-300">2x Click: Teleport</span>
          <span className="text-zinc-500">•</span>
          <span>Shift: Boost</span>
        </div>
      )}

      {/* Main Control Bar */}
      <div className="flex items-center gap-1.5 p-1 rounded-lg bg-zinc-950/90 backdrop-blur-md border border-zinc-800 shadow-2xl">
        {/* Reset Camera */}
        <button onClick={resetCamera} title="Reset Camera (R)" className={btnBase}>
          <RotateCcw size={13} />
        </button>

        {divider}

        {/* Navigation Mode Segmented Controls */}
        <div className="flex items-center gap-0.5 bg-zinc-900/80 p-0.5 rounded-md border border-zinc-800/80">
          {navModes.map((mode) => (
            <button
              key={mode.id}
              onClick={() => setNavigationMode(mode.id)}
              title={mode.tooltip}
              className={settings.navigationMode === mode.id ? btnActive : btnBase}
            >
              {mode.icon}
              <span className="hidden sm:inline">{mode.label}</span>
            </button>
          ))}
        </div>

        {/* Fly / Street Speed Slider */}
        {(settings.navigationMode === 'fly' || settings.navigationMode === 'street') && (
          <>
            {divider}
            <div className="flex items-center gap-1.5 px-1.5 text-zinc-300 text-[11px]">
              <span className="text-[10px] text-zinc-400">Speed</span>
              <input
                type="range"
                min="0.2"
                max="4.0"
                step="0.2"
                value={settings.flySpeed}
                onChange={(e) => setFlySpeed(parseFloat(e.target.value))}
                className="w-14 h-1 bg-zinc-700 rounded appearance-none cursor-pointer accent-sky-400"
                title={`Speed: ${settings.flySpeed.toFixed(1)}x (Scroll wheel also adjusts speed)`}
              />
              <span className="text-[10px] text-sky-400 font-semibold w-7 tabular-nums">
                {settings.flySpeed.toFixed(1)}x
              </span>
            </div>
          </>
        )}

        {divider}

        {/* Toggle Grid */}
        <button onClick={toggleGrid} title="Toggle Grid (G)" className={settings.showGrid ? btnActive : btnBase}>
          <Grid size={13} />
        </button>

        {/* Toggle Wireframe */}
        <button
          onClick={toggleWireframe}
          title="Toggle Wireframe (W)"
          className={settings.showWireframe ? btnActive : btnBase}
        >
          <Box size={13} />
        </button>

        {/* Toggle Flat / Smooth Shading */}
        <button
          onClick={() => setShadingMode(settings.shadingMode === 'flat' ? 'smooth' : 'flat')}
          title={`Shading: ${settings.shadingMode === 'flat' ? 'Flat Shading (Click for Smooth)' : 'Smooth Shading (Click for Flat)'}`}
          className={settings.shadingMode === 'flat' ? btnActive : btnBase}
        >
          <Sliders size={13} />
          <span className="text-[10px] uppercase font-mono">{settings.shadingMode}</span>
        </button>

        {/* Point Size Slider (when in Point Cloud mode) */}
        {showPointSlider && (
          <>
            {divider}
            <div className="flex items-center gap-1.5 px-1.5 text-zinc-300 text-[11px]">
              <CircleDot size={12} className="text-white shrink-0" />
              <span className="text-[10px] text-zinc-400">Size</span>
              <input
                type="range"
                min="0.2"
                max="3.0"
                step="0.1"
                value={settings.pointSize}
                onChange={(e) => setPointCloudSettings({ pointSize: parseFloat(e.target.value) })}
                className="w-16 h-1 bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-white"
                title={`Point Size: ${settings.pointSize.toFixed(1)}x`}
              />
              <span className="text-[10px] text-white w-6 tabular-nums">
                {settings.pointSize.toFixed(1)}x
              </span>
            </div>
          </>
        )}

        {/* Fullscreen */}
        {workspace !== 'renderer' && (
          <>
            {divider}
            <button onClick={toggleFullscreen} title="Toggle Fullscreen (F)" className={btnBase}>
              {isFullscreen ? <Minimize size={13} /> : <Maximize size={13} />}
            </button>
          </>
        )}
      </div>
    </div>
  );
};
