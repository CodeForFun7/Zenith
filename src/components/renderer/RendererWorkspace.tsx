import React from 'react';
import { FileExplorer } from './FileExplorer';
import { ViewerTabs } from '../viewer/ViewerTabs';
import { ThreeCanvas } from '../viewer/ThreeCanvas';
import { ViewerControls } from '../viewer/ViewerControls';
import { ReliefControlPanel } from '../viewer/ReliefControlPanel';

export const RendererWorkspace: React.FC = () => {
  return (
    <div className="flex-1 flex flex-row min-w-0 min-h-0 overflow-hidden bg-zinc-950">
      {/* Left: File Explorer Sidebar */}
      <aside className="w-56 border-r border-zinc-800 shrink-0 flex flex-col overflow-hidden">
        <FileExplorer />
      </aside>

      {/* Right: 3D Viewer */}
      <main className="flex-1 flex flex-col min-w-0 min-h-0 bg-zinc-950 overflow-hidden relative">
        <ViewerTabs />
        <div className="relative flex-1 min-h-0 overflow-hidden">
          <ThreeCanvas />
          <ViewerControls />
          <ReliefControlPanel />
        </div>
      </main>
    </div>
  );
};
