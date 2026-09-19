import React from 'react';
import { useViewerStore } from '../../stores/viewer.store';
import { useRendererStore, OpenedRenderFile, normalizePath } from '../../stores/renderer.store';
import { useUiStore } from '../../stores/ui.store';
import { useGenerationStore } from '../../stores/generation.store';
import { useImageStore } from '../../stores/image.store';
import { ViewerMode } from '../../types/viewer';
import { Box, File, Sparkles, Download, FileBox, X } from 'lucide-react';


export const ViewerTabs: React.FC = () => {
  const { settings, setMode, loadedFilePath, setLoadedFile } = useViewerStore();
  const { openedFiles, selectedFilePath, selectFile, closeFile } = useRendererStore();
  const { setExportModalOpen, workspace } = useUiStore();

  const allTabs: { id: ViewerMode; label: string; icon: React.ReactNode }[] = [
    { id: 'terrain',      label: '3D Render',   icon: <Box size={12} /> },
    { id: 'pointcloud',   label: 'Point Cloud',  icon: <File size={12} /> },
    { id: 'geosplatting', label: 'Geo Splatting', icon: <Sparkles size={12} /> },
  ];

  const handleModeTabClick = (tabId: ViewerMode) => {
    setMode(tabId);
    const { result } = useGenerationStore.getState();
    const { images, selectedImageId } = useImageStore.getState();
    const activeImage = images.find((i) => i.id === selectedImageId);
    const hasMatch = result && activeImage && result.imageId === activeImage.id;
    const plyPath = activeImage?.plyPath || (hasMatch ? result.plyPath : undefined);
    const glbPath = activeImage?.glbPath || (hasMatch ? result.glbPath : undefined);

    if (tabId === 'geosplatting' && plyPath) {
      setLoadedFile(plyPath, 'ply');
    } else if (glbPath) {
      setLoadedFile(glbPath, 'glb');
    }
  };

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

    const isClosingActiveFile = [loadedFilePath, selectedFilePath]
      .some((activePath) => activePath && normalizePath(activePath) === norm);
    if (isClosingActiveFile) {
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
                      ? 'bg-zinc-800 text-white border-zinc-500 font-medium'
                      : 'bg-zinc-900/80 text-white hover:bg-zinc-800 border-zinc-800'
                  }`}
                >
                  <FileBox size={12} className="text-white shrink-0" />
                  <span className="truncate max-w-37.5 text-white font-medium">{file.name}</span>
                  <button
                    onClick={(e) => handleCloseFile(e, file.path)}
                    className="p-0.5 rounded text-zinc-400 hover:text-rose-400 hover:bg-zinc-700/50 transition-colors"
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
                onClick={() => handleModeTabClick(tab.id)}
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
