import React from 'react';
import { useViewerStore } from '../../stores/viewer.store';
import { useRendererStore } from '../../stores/renderer.store';
import { useUiStore } from '../../stores/ui.store';
import { RotateCcw, Grid, Box, Maximize, Minimize, CircleDot } from 'lucide-react';

export const ViewerControls: React.FC = () => {
  const {
    settings,
    resetCamera,
    toggleGrid,
    toggleWireframe,
    isFullscreen,
    toggleFullscreen,
    setPointCloudSettings,
    loadedFileType,
    loadedFilePath,
  } = useViewerStore();
  const { selectedFilePath } = useRendererStore();
  const { workspace } = useUiStore();

  const btnBase = 'p-1.5 rounded text-zinc-500 hover:text-white hover:bg-zinc-800 transition-colors';
  const btnActive = 'p-1.5 rounded text-zinc-200 bg-zinc-800 transition-colors';
  const divider = <div className="h-4 w-px bg-zinc-800" />;

  const showWireframe = settings.mode === 'terrain' && workspace !== 'renderer';

  // In generator: show slider only on point cloud mode (not on 3D render or geo splatting)
  // In renderer: show slider only for .glb files
  const activeExt = (loadedFilePath || selectedFilePath)?.split('.').pop()?.toLowerCase() ?? '';
  const isGlb = loadedFileType === 'glb' || activeExt === 'glb';
  const showPointSlider = workspace === 'renderer'
    ? isGlb
    : settings.mode === 'pointcloud';

  return (
    <div className="absolute bottom-4 left-4 z-20 flex items-center gap-1.5 p-1 rounded bg-zinc-950/90 backdrop-blur-sm border border-zinc-800 shadow-xl select-none">
      <button onClick={resetCamera} title="Reset Camera (R)" className={btnBase}>
        <RotateCcw size={13} />
      </button>
      {divider}
      <button onClick={toggleGrid} title="Toggle Grid (G)" className={settings.showGrid ? btnActive : btnBase}>
        <Grid size={13} />
      </button>
      {showWireframe && (
        <>
          {divider}
          <button onClick={toggleWireframe} title="Toggle Wireframe (W)" className={settings.showWireframe ? btnActive : btnBase}>
            <Box size={13} />
          </button>
        </>
      )}
      {showPointSlider && (
        <>
          {divider}
          <div className="flex items-center gap-1.5 px-1.5 text-zinc-300 text-[11px] font-mono">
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
            <span className="text-[10px] text-white w-6 font-mono">
              {settings.pointSize.toFixed(1)}x
            </span>
          </div>
        </>
      )}
      {workspace !== 'renderer' && (
        <>
          {divider}
          <button onClick={toggleFullscreen} title="Toggle Fullscreen (F)" className={btnBase}>
            {isFullscreen ? <Minimize size={13} /> : <Maximize size={13} />}
          </button>
        </>
      )}
    </div>
  );
};
