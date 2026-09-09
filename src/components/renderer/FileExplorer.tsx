import React from 'react';
import {
  FolderOpen, Folder, FolderMinus,
  ChevronRight, ChevronDown,
  FileBox, Cloud, Sparkles, File, Plus
} from 'lucide-react';
import { useRendererStore, FileEntry } from '../../stores/renderer.store';
import { useViewerStore } from '../../stores/viewer.store';
import { useUiStore } from '../../stores/ui.store';
import { callTauriCommand } from '../../services/tauri.service';

const FILE_ICONS: Record<string, React.ReactNode> = {
  ply: <Cloud size={12} className="text-blue-400" />,
  gltf: <FileBox size={12} className="text-emerald-400" />,
  glb: <FileBox size={12} className="text-emerald-400" />,
  splat: <Sparkles size={12} className="text-purple-400" />,
  ksplat: <Sparkles size={12} className="text-purple-400" />,
};

const VIEWER_TYPES: Record<string, 'glb' | 'ply' | 'gltf'> = {
  ply: 'ply',
  glb: 'glb',
  gltf: 'gltf',
  splat: 'glb',
  ksplat: 'glb',
};

const VIEWER_MODES: Record<string, 'terrain' | 'pointcloud' | 'geosplatting'> = {
  ply: 'pointcloud',
  glb: 'terrain',
  gltf: 'terrain',
  splat: 'geosplatting',
  ksplat: 'geosplatting',
};

const FileNode: React.FC<{ entry: FileEntry; depth: number }> = ({ entry, depth }) => {
  const { selectFile, toggleFolder, selectedFilePath } = useRendererStore();
  const { setLoadedFile, setMode } = useViewerStore();
  const { addToast } = useUiStore();

  const ext = entry.isDir ? '' : entry.name.split('.').pop()?.toLowerCase() ?? '';
  const isSelected = selectedFilePath === entry.path;
  const isSupported = !entry.isDir && ext in FILE_ICONS;

  const handleClick = () => {
    if (entry.isDir) {
      toggleFolder(entry.path);
    } else if (isSupported) {
      selectFile(entry.path);
      const vType = VIEWER_TYPES[ext];
      const vMode = VIEWER_MODES[ext];
      if (vType && vMode) {
        setLoadedFile(entry.path, vType);
        setMode(vMode);
        addToast(`Opened ${entry.name}`, 'success');
      }
    }
  };

  return (
    <div>
      <div
        onClick={handleClick}
        className={`flex items-center gap-1.5 py-0.5 pr-2 rounded cursor-pointer text-[11px] transition-colors select-none ${
          isSelected
            ? 'bg-zinc-800 text-white'
            : isSupported || entry.isDir
              ? 'text-zinc-400 hover:text-white hover:bg-zinc-900'
              : 'text-zinc-600 cursor-default'
        }`}
        style={{ paddingLeft: `${8 + depth * 12}px` }}
      >
        {entry.isDir ? (
          <>
            {entry.expanded
              ? <ChevronDown size={10} className="text-zinc-500 shrink-0" />
              : <ChevronRight size={10} className="text-zinc-500 shrink-0" />}
            {entry.expanded
              ? <FolderOpen size={12} className="text-yellow-600 shrink-0" />
              : <Folder size={12} className="text-yellow-600 shrink-0" />}
          </>
        ) : (
          <>
            <span className="w-[10px] shrink-0" />
            {FILE_ICONS[ext] ?? <File size={12} className="text-zinc-600 shrink-0" />}
          </>
        )}
        <span className="truncate">{entry.name}</span>
      </div>
      {entry.isDir && entry.expanded && entry.children && (
        <div>
          {entry.children.map((child) => (
            <FileNode key={child.path} entry={child} depth={depth + 1} />
          ))}
          {entry.children.length === 0 && (
            <div className="text-[10px] text-zinc-700 italic" style={{ paddingLeft: `${20 + (depth + 1) * 12}px` }}>empty folder</div>
          )}
        </div>
      )}
    </div>
  );
};

export const FileExplorer: React.FC = () => {
  const { rootFolders, removeFolder, addFolder } = useRendererStore();
  const { addToast } = useUiStore();

  const handleAddFolder = async () => {
    try {
      const result = await callTauriCommand<{ path: string; tree: FileEntry } | null>('open_folder_dialog');
      if (!result) return;
      addFolder(result.tree);
    } catch (err: any) {
      addToast(`Could not open folder: ${err?.message ?? String(err)}`, 'error');
    }
  };

  return (
    <div className="flex flex-col h-full bg-zinc-950 select-none">
      {/* Header */}
      <div className="h-9 px-3 border-b border-zinc-800 flex items-center justify-between shrink-0">
        <span className="text-[10px] uppercase font-bold tracking-widest text-zinc-500 font-mono">Explorer</span>
        <button
          onClick={handleAddFolder}
          title="Add Folder"
          className="p-1 rounded text-zinc-500 hover:text-white hover:bg-zinc-800 transition-colors"
        >
          <Plus size={13} />
        </button>
      </div>

      {/* File tree */}
      <div className="flex-1 overflow-y-auto py-1">
        {rootFolders.length === 0 ? (
          <div className="p-4 text-center">
            <FolderOpen size={24} className="text-zinc-700 mx-auto mb-2" />
            <p className="text-xs text-zinc-600">No folder open.</p>
            <button
              onClick={handleAddFolder}
              className="mt-2 text-xs text-zinc-500 hover:text-white underline transition-colors"
            >
              Add a folder
            </button>
          </div>
        ) : (
          rootFolders.map((folder) => (
            <div key={folder.path}>
              <div className="flex items-center justify-between px-2 py-0.5 group">
                <FileNode entry={folder} depth={0} />
                <button
                  onClick={() => removeFolder(folder.path)}
                  title="Remove folder"
                  className="opacity-0 group-hover:opacity-100 p-0.5 rounded text-zinc-600 hover:text-zinc-300 transition-all"
                >
                  <FolderMinus size={11} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
