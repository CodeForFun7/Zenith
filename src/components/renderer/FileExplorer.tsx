import React from 'react';
import {
  FolderOpen,
  Folder,
  FolderPlus,
  ChevronRight,
  ChevronDown,
  FileBox,
  Sparkles,
  File,
  X,
  Minimize2,
  Box,
} from 'lucide-react';
import { useRendererStore, FileEntry } from '../../stores/renderer.store';
import { useViewerStore } from '../../stores/viewer.store';
import { useUiStore } from '../../stores/ui.store';
import { callTauriCommand } from '../../services/tauri.service';

const FILE_ICONS: Record<string, React.ReactNode> = {
  obj: <Box size={13} className="text-amber-400 shrink-0" />,
  glb: <FileBox size={13} className="text-emerald-400 shrink-0" />,
  ply: <Sparkles size={13} className="text-purple-400 shrink-0" />,
};

export const ACCEPTED_3D_EXTENSIONS = new Set([
  'obj',
  'glb',
  'ply',
]);

export function has3DContent(entry: FileEntry): boolean {
  if (!entry.isDir) {
    const ext = entry.name.split('.').pop()?.toLowerCase() ?? '';
    return ACCEPTED_3D_EXTENSIONS.has(ext);
  }
  return (entry.children ?? []).some(has3DContent);
}

const VIEWER_TYPES: Record<string, 'obj' | 'glb' | 'ply'> = {
  obj: 'obj',
  glb: 'glb',
  ply: 'ply',
};

const VIEWER_MODES: Record<string, 'terrain' | 'pointcloud' | 'geosplatting'> = {
  obj: 'terrain',
  glb: 'pointcloud',
  ply: 'geosplatting',
};


const FileItem: React.FC<{ entry: FileEntry; depth: number }> = ({ entry, depth }) => {
  const { selectedFilePath, selectFile, openFile } = useRendererStore();
  const { setLoadedFile, setMode } = useViewerStore();
  const { addToast } = useUiStore();

  const ext = entry.name.split('.').pop()?.toLowerCase() ?? '';
  const isSelected = selectedFilePath === entry.path;
  const isSupported = ext in VIEWER_MODES;

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    const vType = VIEWER_TYPES[ext];
    const vMode = VIEWER_MODES[ext];
    if (vType && vMode) {
      openFile({ path: entry.path, name: entry.name, type: vType });
      selectFile(entry.path);
      setLoadedFile(entry.path, vType);
      setMode(vMode);
      addToast(`Opened ${entry.name}`, 'success');
    }
  };

  return (
    <div
      onClick={handleClick}
      className={`group flex items-center gap-1.5 py-1 pr-2 rounded cursor-pointer text-[12px] transition-colors select-none ${
        isSelected
          ? 'bg-zinc-800 text-white font-medium'
          : isSupported
          ? 'text-zinc-300 hover:text-white hover:bg-zinc-900'
          : 'text-zinc-500 hover:text-zinc-400 hover:bg-zinc-900/50'
      }`}
      style={{ paddingLeft: `${depth * 14 + 22}px` }}
    >
      <span className="shrink-0">
        {isSelected ? (
          <File size={13} className="text-white shrink-0" />
        ) : (
          FILE_ICONS[ext] ?? <File size={13} className="text-zinc-500 shrink-0" />
        )}
      </span>
      <span className="truncate">{entry.name}</span>
      {isSupported && (
        <span className="ml-auto text-[9px] font-mono uppercase text-zinc-600 group-hover:text-zinc-400">
          {ext}
        </span>
      )}
    </div>
  );
};

const FolderItem: React.FC<{
  entry: FileEntry;
  depth: number;
  isRoot?: boolean;
  onRemoveRoot?: () => void;
}> = ({ entry, depth, isRoot, onRemoveRoot }) => {
  const { isExpanded, toggleFolder } = useRendererStore();
  const expanded = isExpanded(entry.path);

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    toggleFolder(entry.path);
  };

  return (
    <div className="w-full">
      {/* Folder Row */}
      <div
        onClick={handleToggle}
        className={`group flex items-center justify-between py-1 pr-2 rounded cursor-pointer text-[12px] transition-colors select-none ${
          isRoot
            ? 'font-semibold text-white hover:bg-zinc-900 bg-zinc-950/60 border-b border-zinc-900/60'
            : 'text-zinc-300 hover:text-white hover:bg-zinc-900/80'
        }`}
        style={{ paddingLeft: `${depth * 14 + (isRoot ? 8 : 10)}px` }}
      >
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <span className="text-zinc-500 group-hover:text-zinc-300 transition-colors shrink-0">
            {expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
          </span>
          {expanded ? (
            <FolderOpen size={13} className={`${isRoot ? 'text-white' : 'text-amber-500'} shrink-0`} />
          ) : (
            <Folder size={13} className={`${isRoot ? 'text-white' : 'text-amber-500'} shrink-0`} />
          )}
          <span className={`truncate ${isRoot ? 'text-white font-semibold' : ''}`}>{entry.name}</span>
        </div>

        {isRoot && onRemoveRoot && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onRemoveRoot();
            }}
            title="Remove folder"
            className="opacity-0 group-hover:opacity-100 p-0.5 rounded text-zinc-500 hover:text-rose-400 hover:bg-zinc-800 transition-all shrink-0"
          >
            <X size={12} />
          </button>
        )}
      </div>

      {/* Children tree */}
      {expanded && (
        <div className="w-full">
          {(() => {
            const validChildren = (entry.children ?? []).filter((child) => {
              if (child.isDir) {
                return has3DContent(child);
              }
              const ext = child.name.split('.').pop()?.toLowerCase() ?? '';
              return ACCEPTED_3D_EXTENSIONS.has(ext);
            });

            if (validChildren.length === 0) {
              return (
                <div
                  className="text-[11px] text-zinc-600 italic py-1"
                  style={{ paddingLeft: `${(depth + 1) * 14 + 22}px` }}
                >
                  (no supported files)
                </div>
              );
            }

            return validChildren.map((child) =>
              child.isDir ? (
                <FolderItem key={child.path} entry={child} depth={depth + 1} />
              ) : (
                <FileItem key={child.path} entry={child} depth={depth + 1} />
              )
            );
          })()}
        </div>
      )}
    </div>
  );
};

export const FileExplorer: React.FC = () => {
  const { rootFolders, removeFolder, addFolder, collapseAll } = useRendererStore();
  const { addToast } = useUiStore();

  const handleAddFolder = async () => {
    try {
      const result = await callTauriCommand<{ path: string; tree: FileEntry } | null>('open_folder_dialog');
      if (!result) return;
      addFolder(result.tree);
      addToast(`Opened folder: ${result.tree.name}`, 'success');
    } catch (err: any) {
      addToast(`Could not open folder: ${err?.message ?? String(err)}`, 'error');
    }
  };

  return (
    <div className="flex flex-col h-full bg-zinc-950 select-none">
      {/* Header */}
      <div className="h-9 px-3 border-b border-zinc-800 flex items-center justify-between shrink-0">
        <span className="text-[10px] uppercase font-bold tracking-widest text-zinc-500 font-mono">
          Explorer
        </span>
        <div className="flex items-center gap-1">
          {rootFolders.length > 0 && (
            <button
              onClick={collapseAll}
              title="Collapse All Folders"
              className="p-1 rounded text-zinc-500 hover:text-white hover:bg-zinc-800 transition-colors"
            >
              <Minimize2 size={12} />
            </button>
          )}
          <button
            onClick={handleAddFolder}
            title="Open Folder"
            className="p-1 rounded text-zinc-500 hover:text-white hover:bg-zinc-800 transition-colors"
          >
            <FolderPlus size={13} />
          </button>
        </div>
      </div>

      {/* File Tree View */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden py-1">
        {rootFolders.length === 0 ? (
          <div className="p-4 text-center mt-6">
            <FolderOpen size={28} className="text-zinc-700 mx-auto mb-2" />
            <p className="text-xs text-zinc-500 font-medium">No folder open</p>
            <p className="text-[11px] text-zinc-600 mt-1 max-w-45 mx-auto">
              Open a folder containing .obj, .glb, or .ply files.
            </p>
            <button
              onClick={handleAddFolder}
              className="mt-3 text-xs text-zinc-300 hover:text-white bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 px-3 py-1.5 rounded transition-colors inline-flex items-center gap-1.5"
            >
              <FolderPlus size={12} />
              Open Folder
            </button>
          </div>
        ) : (
          rootFolders.map((folder) => (
            <FolderItem
              key={folder.path}
              entry={folder}
              depth={0}
              isRoot={true}
              onRemoveRoot={() => removeFolder(folder.path)}
            />
          ))
        )}
      </div>
    </div>
  );
};
