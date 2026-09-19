import React, { useEffect } from 'react';
import { Image as ImageIcon } from 'lucide-react';
import { FileExplorer } from './FileExplorer';
import { ViewerTabs } from '../viewer/ViewerTabs';
import { ThreeCanvas } from '../viewer/ThreeCanvas';
import { ViewerControls } from '../viewer/ViewerControls';
import { ReliefControlPanel } from '../viewer/ReliefControlPanel';
import { useRendererStore } from '../../stores/renderer.store';
import { useViewerStore } from '../../stores/viewer.store';
import { useGenerationStore } from '../../stores/generation.store';

export const RendererWorkspace: React.FC = () => {
  const { selectedFilePath } = useRendererStore();
  const { loadedFilePath } = useViewerStore();
  const { result } = useGenerationStore();

  useEffect(() => {
    if (result?.glbPath) {
      const rendererState = useRendererStore.getState();
      const viewerState = useViewerStore.getState();
      const glbName = result.glbPath.split(/[\\/]/).pop() || 'terrain.glb';
      rendererState.openFile({
        path: result.glbPath,
        name: glbName,
        type: 'glb',
      });
      if (!rendererState.selectedFilePath) {
        rendererState.selectFile(result.glbPath);
      }
      if (!viewerState.loadedFilePath) {
        viewerState.setLoadedFile(result.glbPath, 'glb');
      }
    }
  }, [result?.glbPath]);

  const activePath = loadedFilePath || selectedFilePath;
  const activeExt = activePath?.split('.').pop()?.toLowerCase() ?? '';
  const hasFileSelected = Boolean(activeExt && (activeExt === 'obj' || activeExt === 'glb' || activeExt === 'ply'));

  return (
    <div className="flex-1 flex flex-row min-w-0 min-h-0 overflow-hidden bg-zinc-950">
      {/* Left: File Explorer Sidebar */}
      <aside className="w-56 border-r border-zinc-800 shrink-0 flex flex-col overflow-hidden">
        <FileExplorer />
      </aside>

      {/* Right: Main Window / 3D Viewer */}
      <main className="flex-1 flex flex-col min-w-0 min-h-0 bg-zinc-950 overflow-hidden relative">
        {hasFileSelected ? (
          <>
            <ViewerTabs />
            <div className="relative flex-1 min-h-0 overflow-hidden">
              <ThreeCanvas />
              <ViewerControls />
              <ReliefControlPanel />
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center select-none">
            <div className="w-16 h-16 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-center mb-4 text-zinc-500 shadow-inner">
              <ImageIcon size={32} className="text-zinc-500" />
            </div>
            <h2 className="text-lg font-semibold text-zinc-200 tracking-tight">
              Pick an image to render
            </h2>
            <p className="text-xs text-zinc-500 mt-1.5 max-w-sm leading-relaxed">
              Open a folder from the explorer or select a .obj, .glb, or .ply file to visualize it in the 3D viewport.
            </p>
          </div>
        )}
      </main>
    </div>
  );
};
