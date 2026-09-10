import React from 'react';
import { useViewerStore } from '../../stores/viewer.store';
import { useUiStore } from '../../stores/ui.store';
import { RotateCcw, Grid, Box, Maximize, Minimize } from 'lucide-react';

export const ViewerControls: React.FC = () => {
  const { settings, resetCamera, toggleGrid, toggleWireframe, isFullscreen, toggleFullscreen } = useViewerStore();
  const { workspace } = useUiStore();

  const btnBase = 'p-1.5 rounded text-zinc-500 hover:text-white hover:bg-zinc-800 transition-colors';
  const btnActive = 'p-1.5 rounded text-zinc-200 bg-zinc-800 transition-colors';
  const divider = <div className="h-4 w-px bg-zinc-800" />;

  const showWireframe = settings.mode === 'terrain';

  return (
    <div className="absolute bottom-4 left-4 z-20 flex items-center gap-1 p-1 rounded bg-zinc-950/90 backdrop-blur-sm border border-zinc-800 shadow-xl select-none">
      <button onClick={resetCamera} title="Reset Camera (R)" className={btnBase}>
        <RotateCcw size={13} />
      </button>
      {divider}
      <button onClick={toggleGrid} title="Toggle Grid (G)" className={settings.showGrid ? btnActive : btnBase}>
        <Grid size={13} />
      </button>
      {showWireframe && (
        <>
          <button onClick={toggleWireframe} title="Toggle Wireframe (W)" className={settings.showWireframe ? btnActive : btnBase}>
            <Box size={13} />
          </button>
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
