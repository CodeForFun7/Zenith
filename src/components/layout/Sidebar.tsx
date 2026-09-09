import React from 'react';
import { ModelList } from '../models/ModelList';
import { SystemStats } from '../system/SystemStats';
import { FileLoaderPanel } from '../generation/FileLoaderPanel';
import { HistoryPanel } from '../generation/HistoryPanel';

export const Sidebar: React.FC = () => {
  return (
    <aside className="w-56 bg-zinc-950 border-r border-zinc-800 flex flex-col justify-between shrink-0 select-none overflow-hidden h-full">
      <div className="flex-1 overflow-y-auto px-2.5 py-3">
        {/* MODELS Section */}
        <div>
          <div className="px-1 mb-2">
            <span className="text-[10px] uppercase font-bold tracking-widest text-zinc-600 font-mono">Models</span>
          </div>
          <ModelList />
        </div>

        {/* FILES Section */}
        <FileLoaderPanel />

        {/* HISTORY Section */}
        <HistoryPanel />
      </div>

      {/* System Hardware Monitoring Footer */}
      <SystemStats />
    </aside>
  );
};
