import React from 'react';
import { useViewerStore } from '../../stores/viewer.store';
import { useRendererStore, OpenedRenderFile, normalizePath } from '../../stores/renderer.store';
import { useUiStore } from '../../stores/ui.store';
import { ViewerMode } from '../../types/viewer';
import { Box, File, Sparkles, Download, FileBox, X } from 'lucide-react';

const TYPE_ICONS: Record<string, React.ReactNode> = {
  obj: <Box size={12} className="text-amber-400 shrink-0" />,
  glb: <FileBox size={12} className="text-emerald-400 shrink-0" />,
  ply: <Sparkles size={12} className="text-purple-400 shrink-0" />,
};

export const ViewerTabs: React.FC = () => {
  const { settings, setMode, loadedFilePath, setLoadedFile } = useViewerStore();
  const { openedFiles, selectedFilePath, selectFile, closeFile } = useRendererStore();
  const { setExportModalOpen, workspace } = useUiStore();

  const allTabs: { id: ViewerMode; label: string; icon: React.ReactNode }[] = [
    { id: 'terrain',      label: '3D Render',   icon: <Box size={12} /> },
    { id: 'pointcloud',   label: 'Point Cloud',  icon: <File size={12} /> },
    { id: 'geosplatting', label: 'Geo Splatting', icon: <Sparkles size={12} /> },
  ];

  const handleSelectFile = (file: OpenedRenderFile) => {
    selectFile(file.path);
    setLoadedFile(file.path, file.type);
    if (file.type === 'ply') setMode('geosplatting');
    else if (file.type === 'glb') setMode('pointcloud');
    else setMode('terrain');
  };

  const handleCloseFile = (e: React.MouseEvent, path: string) => {
    e.stopPropagation();
    const norm = normalizePath(path);
    const remaining = openedFiles.filter((f) => normalizePath(f.path) !== norm);
    closeFile(path);

    const activePath = loadedFilePath || selectedFilePath;
    if (activePath && normalizePath(activePath) === norm) {
      if (remaining.length > 0) {
        const next = remaining[remaining.length - 1];
        selectFile(next.path);
        setLoadedFile(next.path, next.type);
        if (next.type === 'ply') setMode('geosplatting');
        else if (next.type === 'glb') setMode('pointcloud');
        else setMode('terrain');
      } else {
        selectFile(null);
        setLoadedFile(null, null);
      }
    }
  };


  return (
    <div className="h-9 px-2 bg-zinc-950 border-b border-zinc-800 flex items-center justify-between shrink-0 select-none text-xs overflow-x-auto">
      {/* Mode tabs or Opened Files in Renderer */}
      <div className="flex items-center gap-1.5 flex-nowrap">
        {workspace === 'renderer' ? (
          openedFiles.length > 0 ? (
            openedFiles.map((file) => {
              const activePath = loadedFilePath || selectedFilePath;
              const isSelected = activePath ? normalizePath(activePath) === normalizePath(file.path) : false;
              return (
                <div
                  key={file.path}
                  onClick={() => handleSelectFile(file)}
                  className={`group h-7 px-2.5 rounded flex items-center gap-2 cursor-pointer transition-all text-[11px] font-mono border ${
                    isSelected
                      ? 'bg-zinc-800 text-white border-zinc-600 font-medium'
                      : 'bg-zinc-900/60 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900 border-zinc-800/80'
                  }`}
                >
                  {TYPE_ICONS[file.type] ?? <File size={12} className="text-zinc-400" />}
                  <span className="truncate max-w-[150px]">{file.name}</span>
                  <button
                    onClick={(e) => handleCloseFile(e, file.path)}
                    className="p-0.5 rounded text-zinc-500 hover:text-rose-400 hover:bg-zinc-700/50 transition-colors"
                    title={`Close ${file.name}`}
                  >
                    <X size={11} />
                  </button>
                </div>
              );
            })
          ) : (
            <span className="text-[11px] font-mono text-zinc-600 px-2">
              Select a file to render
            </span>
          )
        ) : (
          allTabs.map((tab) => {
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
          })
        )}
      </div>

      {/* Export button (only in Generator workspace) */}
      {workspace !== 'renderer' && (
        <button
          onClick={() => setExportModalOpen(true)}
          className="h-7 px-3 rounded flex items-center gap-1.5 text-[11px] font-mono text-zinc-500 hover:text-white hover:bg-zinc-800 border border-transparent hover:border-zinc-700 transition-all"
          title="Export 3D asset"
        >
          <Download size={12} />
          <span>Export</span>
        </button>
      )}
    </div>
  );
};
