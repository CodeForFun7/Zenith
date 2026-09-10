import React, { useRef, useState, useCallback, useEffect } from 'react';
import { FileUp, Image as ImageIcon } from 'lucide-react';
import { validateImageFile } from '../../utils/validation.utils';
import { processImportedFile, processImportedPath } from '../../services/image.service';
import { isTauri, callTauriCommand } from '../../services/tauri.service';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { useImageStore } from '../../stores/image.store';
import { useUiStore } from '../../stores/ui.store';
import { Button } from '../ui/Button';

// Module-level deduplication locks that persist across unmount/remount
const activeImportLocks = new Set<string>();
const recentImportTimestamps = new Map<string, number>();

function acquireImportLock(key: string): boolean {
  const norm = key.toLowerCase().trim();
  const now = Date.now();
  const last = recentImportTimestamps.get(norm);
  if (last && now - last < 3000) {
    return false;
  }
  if (activeImportLocks.has(norm)) {
    return false;
  }
  recentImportTimestamps.set(norm, now);
  activeImportLocks.add(norm);
  setTimeout(() => {
    activeImportLocks.delete(norm);
  }, 3000);
  return true;
}

// Module-level singleton listener for Tauri drag & drop to prevent multiple registrations
let globalUnlisten: (() => void) | null = null;
let globalDropHandler: ((paths: string[]) => void) | null = null;
let globalHoverHandler: ((isOver: boolean) => void) | null = null;
let isSettingUpGlobalListener = false;

function initGlobalTauriDragDrop() {
  if (!isTauri() || globalUnlisten || isSettingUpGlobalListener) return;
  isSettingUpGlobalListener = true;

  getCurrentWindow()
    .onDragDropEvent((event) => {
      if (event.payload.type === 'enter' || event.payload.type === 'over') {
        globalHoverHandler?.(true);
      } else if (event.payload.type === 'leave') {
        globalHoverHandler?.(false);
      } else if (event.payload.type === 'drop') {
        globalHoverHandler?.(false);
        const paths = event.payload.paths;
        if (paths && paths.length > 0) {
          globalDropHandler?.(paths);
        }
      }
    })
    .then((unlisten) => {
      globalUnlisten = unlisten;
      isSettingUpGlobalListener = false;
    })
    .catch((err) => {
      console.warn('Failed to listen to Tauri drag & drop:', err);
      isSettingUpGlobalListener = false;
    });
}

export const ImageDropzone: React.FC = () => {
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { addImage, initializePresets } = useImageStore();
  const { addToast } = useUiStore();
  const dragCounter = useRef(0);

  const handleFiles = useCallback(async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (!acquireImportLock(file.name)) continue;

      const validation = validateImageFile(file);
      if (!validation.valid) {
        addToast(validation.error || 'Invalid file format', 'error');
        continue;
      }
      try {
        const satImage = await processImportedFile(file);
        addImage(satImage);
        addToast(`Imported ${file.name}`, 'success');
      } catch (err: any) {
        addToast(`Failed to parse ${file.name}: ${err?.message}`, 'error');
      }
    }
  }, [addImage, addToast]);

  const handlePaths = useCallback(async (paths: string[]) => {
    if (!paths || paths.length === 0) return;
    const allowed = ['png', 'jpg', 'jpeg', 'tif', 'tiff', 'webp'];
    const uniquePaths = Array.from(new Set(paths));

    for (const p of uniquePaths) {
      const fileName = p.split(/[\\/]/).pop() || p;
      if (!acquireImportLock(fileName)) continue;

      const ext = fileName.split('.').pop()?.toLowerCase();
      if (!ext || !allowed.includes(ext)) {
        addToast(`Unsupported format: ${fileName}`, 'error');
        continue;
      }
      try {
        const satImage = await processImportedPath(p);
        addImage(satImage);
        addToast(`Imported ${satImage.name}`, 'success');
      } catch (err: any) {
        addToast(`Failed to import ${fileName}: ${err?.message}`, 'error');
      }
    }
  }, [addImage, addToast]);

  // Keep a stable ref to handlePaths so effect runs only ONCE on mount
  const handlePathsRef = useRef(handlePaths);
  useEffect(() => {
    handlePathsRef.current = handlePaths;
  }, [handlePaths]);

  // Connect to singleton Tauri drag & drop listener
  useEffect(() => {
    initGlobalTauriDragDrop();
    globalDropHandler = (paths: string[]) => {
      handlePathsRef.current(paths);
    };
    globalHoverHandler = (isOver: boolean) => {
      setIsDragOver(isOver);
    };

    return () => {
      globalDropHandler = null;
      globalHoverHandler = null;
    };
  }, []);

  // HTML5 Drag-and-Drop fallbacks (for browser environments only)
  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current++;
    setIsDragOver(true);
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'copy';
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current--;
    if (dragCounter.current <= 0) {
      dragCounter.current = 0;
      setIsDragOver(false);
    }
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current = 0;
    setIsDragOver(false);
    // In Tauri, onDragDropEvent already handles OS file drops.
    // Only handle DOM dataTransfer files in non-Tauri (web) mode.
    if (!isTauri() && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFiles(e.dataTransfer.files);
    }
  }, [handleFiles]);

  const handleSelectImages = async () => {
    if (isTauri()) {
      try {
        const paths = await callTauriCommand<string[] | null>('open_files_dialog', {
          filters: [
            {
              name: 'Images',
              extensions: ['png', 'jpg', 'jpeg', 'tif', 'tiff', 'webp'],
            },
          ],
        });
        if (paths && paths.length > 0) {
          handlePaths(paths);
          return;
        }
      } catch (e) {
        console.warn('Native dialog failed, falling back to input:', e);
      }
    }
    fileInputRef.current?.click();
  };

  return (
    <div
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`relative z-10 h-full min-h-[180px] w-full border border-dashed rounded flex flex-col items-center justify-center p-6 text-center select-none transition-colors pointer-events-auto ${
        isDragOver
          ? 'border-zinc-400 bg-zinc-900/60 scale-[1.01]'
          : 'border-zinc-800 bg-transparent hover:border-zinc-700'
      }`}
    >
      <input
        type="file"
        id="image-upload-input"
        ref={fileInputRef}
        onChange={(e) => handleFiles(e.target.files)}
        multiple
        accept=".png,.jpg,.jpeg,.tif,.tiff,.webp"
        className="hidden"
      />

      {/* Rectangular box with file-upload icon */}
      <div className="w-11 h-11 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-400 mb-3 shadow-inner">
        <FileUp size={20} />
      </div>

      <h4 className="text-sm font-semibold text-zinc-300 mb-1">Import Images</h4>
      <p className="text-xs text-zinc-500 max-w-xs mb-4">
        Drop satellite or aerial imagery here, or click to browse.
      </p>

      <div className="flex items-center gap-3">
        <Button
          size="sm"
          variant="primary"
          icon={<ImageIcon size={13} />}
          onClick={handleSelectImages}
        >
          Select Images
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            initializePresets();
            addToast('Loaded demo satellite presets', 'info');
          }}
        >
          Load Demo
        </Button>
      </div>

      <div className="mt-4 text-[10px] text-zinc-700 font-mono tracking-wider uppercase">
        TIFF · PNG · JPEG · WEBP
      </div>

      {isDragOver && (
        <div className="absolute inset-0 rounded border-2 border-zinc-400 bg-zinc-900/40 flex items-center justify-center pointer-events-none z-20">
          <span className="text-zinc-200 font-semibold text-sm">Drop to Import</span>
        </div>
      )}
    </div>
  );
};
