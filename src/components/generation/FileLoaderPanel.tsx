import React, { useState } from 'react';
import { FolderOpen, ChevronRight, File } from 'lucide-react';
import { useViewerStore } from '../../stores/viewer.store';
import { useUiStore } from '../../stores/ui.store';
import { callTauriCommand } from '../../services/tauri.service';

export const FileLoaderPanel: React.FC = () => {
  const [collapsed, setCollapsed] = useState(false);
  const { loadedFilePath, setLoadedFile, setMode } = useViewerStore();
  const { addToast } = useUiStore();

  const handleOpenFile = async () => {
    try {
      // Invoke Tauri file dialog for 3D files
      const path = await callTauriCommand<string | null>('open_file_dialog', {
        filters: [{ name: '3D Files', extensions: ['glb', 'gltf', 'ply'] }]
      });
      if (!path) return;

      const ext = path.split('.').pop()?.toLowerCase() as 'glb' | 'gltf' | 'ply' | undefined;
      if (!ext || !['glb', 'gltf', 'ply'].includes(ext)) {
        addToast('Unsupported file type', 'error');
        return;
      }

      setLoadedFile(path, ext === 'gltf' ? 'gltf' : ext);
      if (ext === 'ply') setMode('pointcloud');
      else setMode('terrain');

      addToast(`Loaded ${path.split(/[\\/]/).pop()}`, 'success');
    } catch (err: any) {
      addToast(`Failed to open file: ${err?.message ?? String(err)}`, 'error');
    }
  };

  const fileName = loadedFilePath ? loadedFilePath.split(/[\\/]/).pop() : null;

  return (
    <div className="mt-4">
      <button
        onClick={() => setCollapsed(!collapsed)}
        className="flex items-center gap-1 w-full px-1 mb-2 text-[10px] uppercase font-bold tracking-widest text-zinc-600 font-mono hover:text-zinc-400 transition-colors"
      >
        <ChevronRight size={10} className={`transition-transform ${collapsed ? '' : 'rotate-90'}`} />
        Files
      </button>
      {!collapsed && (
        <div className="space-y-1">
          <button
            onClick={handleOpenFile}
            className="w-full flex items-center gap-2 px-2 py-1.5 rounded text-xs text-zinc-400 hover:text-white hover:bg-zinc-800 border border-transparent hover:border-zinc-700 transition-all"
          >
            <FolderOpen size={12} className="text-zinc-600" />
            Open 3D File…
          </button>
          {fileName && (
            <div className="flex items-center gap-2 px-2 py-1 rounded bg-zinc-900 border border-zinc-800 text-[11px] text-zinc-300">
              <File size={11} className="text-zinc-500 shrink-0" />
              <span className="truncate">{fileName}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
