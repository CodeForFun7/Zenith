import React from 'react';
import { useViewerStore } from '../../stores/viewer.store';
import { useUiStore } from '../../stores/ui.store';
import { ViewerMode } from '../../types/viewer';
import { Box, Cloud, Sparkles, Download } from 'lucide-react';

export const ViewerTabs: React.FC = () => {
  const { settings, setMode } = useViewerStore();
  const { setExportModalOpen } = useUiStore();

  const tabs: { id: ViewerMode; label: string; icon: React.ReactNode }[] = [
    { id: 'terrain',      label: '3D Render',   icon: <Box size={12} /> },
    { id: 'pointcloud',   label: 'Point Cloud',  icon: <Cloud size={12} /> },
    { id: 'geosplatting', label: 'Geo Splatting', icon: <Sparkles size={12} /> },
  ];

  return (
    <div className="h-9 px-2 bg-zinc-950 border-b border-zinc-800 flex items-center justify-between shrink-0 select-none text-xs">
      {/* Mode tabs */}
      <div className="flex items-center gap-0.5">
        {tabs.map((tab) => {
          const isActive = settings.mode === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setMode(tab.id)}
              className={`h-7 px-3 rounded flex items-center gap-1.5 font-medium transition-all text-[11px] font-mono tracking-wide ${
                isActive
                  ? 'bg-zinc-800 text-white border border-zinc-600'
                  : 'text-zinc-500 hover:text-zinc-300 hover:bg-zinc-900 border border-transparent'
              }`}
            >
              <span className={isActive ? 'text-zinc-300' : 'text-zinc-600'}>{tab.icon}</span>
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Export button */}
      <button
        onClick={() => setExportModalOpen(true)}
        className="h-7 px-3 rounded flex items-center gap-1.5 text-[11px] font-mono text-zinc-500 hover:text-white hover:bg-zinc-800 border border-transparent hover:border-zinc-700 transition-all"
        title="Export 3D asset"
      >
        <Download size={12} />
        <span>Export</span>
      </button>
    </div>
  );
};
