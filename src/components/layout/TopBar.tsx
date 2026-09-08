import React, { useState, useRef, useEffect } from 'react';
import { Minus, Square, X, FolderOpen, Save, FilePlus, Download, RefreshCw, Layers, Sliders, Info, Keyboard } from 'lucide-react';
import { minimizeWindow, toggleMaximizeWindow, closeWindow, startDragging } from '../../services/tauri.service';
import { useUiStore } from '../../stores/ui.store';
import { useViewerStore } from '../../stores/viewer.store';
import { useImageStore } from '../../stores/image.store';

export const TopBar: React.FC = () => {
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const {
    setExportModalOpen,
    setModelManagerModalOpen,
    setSettingsModalOpen,
    setShortcutsModalOpen,
    setAboutModalOpen,
    addToast,
  } = useUiStore();

  const { setMode, toggleGrid, toggleWireframe, resetCamera } = useViewerStore();
  const { clearAllImages, initializePresets } = useImageStore();

  // Close menus on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener('mousedown', handleClickOutside);
    return () => window.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleMenuClick = (menu: string) => {
    setOpenMenu(openMenu === menu ? null : menu);
  };

  const menuItemClass =
    'w-full text-left px-3 py-1.5 hover:bg-zinc-800 flex items-center gap-2 text-zinc-300 hover:text-white transition-colors';
  const menuClass =
    'absolute top-full left-0 mt-0.5 bg-zinc-900 border border-zinc-700 rounded shadow-2xl py-1 z-50 text-xs min-w-[170px]';
  const menuBtnClass = (active: boolean) =>
    `px-2.5 py-1 rounded text-xs transition-colors cursor-default ${
      active ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-white hover:bg-zinc-800/60'
    }`;

  return (
    <header
      className="h-9 w-full bg-zinc-950 border-b border-zinc-800 flex items-center justify-between select-none shrink-0 z-40 text-xs px-2"
      onMouseDown={(e) => {
        if ((e.target as HTMLElement).tagName !== 'BUTTON' && (e.target as HTMLElement).tagName !== 'A') {
          startDragging();
        }
      }}
    >
      {/* Left: Logo & Menus */}
      <div className="flex items-center gap-2" ref={menuRef}>
        <div className="flex items-center gap-1.5 px-1 py-0.5 select-none cursor-default">
          <span className="font-semibold text-xs tracking-widest text-white uppercase">Zenith</span>
        </div>

        <div className="w-px h-4 bg-zinc-700 mx-1" />

        {/* Desktop Menus */}
        <div className="flex items-center">
          {/* File Menu */}
          <div className="relative">
            <button onClick={() => handleMenuClick('file')} className={menuBtnClass(openMenu === 'file')}>
              File
            </button>
            {openMenu === 'file' && (
              <div className={menuClass}>
                <button
                  onClick={() => { initializePresets(); setOpenMenu(null); addToast('Loaded demo satellite project', 'info'); }}
                  className={menuItemClass}
                >
                  <FilePlus size={13} className="text-zinc-500" /> New Project
                </button>
                <button
                  onClick={() => { const input = document.getElementById('image-upload-input'); if (input) input.click(); setOpenMenu(null); }}
                  className={menuItemClass}
                >
                  <FolderOpen size={13} className="text-zinc-500" /> Import Images...
                </button>
                <button
                  onClick={() => { setExportModalOpen(true); setOpenMenu(null); }}
                  className={menuItemClass}
                >
                  <Download size={13} className="text-zinc-500" /> Export Result...
                </button>
                <div className="h-px bg-zinc-800 my-1" />
                <button
                  onClick={() => { addToast('Project saved to local workspace', 'success'); setOpenMenu(null); }}
                  className={menuItemClass}
                >
                  <Save size={13} className="text-zinc-500" /> Save Project
                </button>
                <div className="h-px bg-zinc-800 my-1" />
                <button
                  onClick={() => { setModelManagerModalOpen(true); setOpenMenu(null); }}
                  className={menuItemClass}
                >
                  <Layers size={13} className="text-zinc-500" /> Model Manager
                </button>
                <div className="h-px bg-zinc-800 my-1" />
                <button
                  onClick={() => closeWindow()}
                  className="w-full text-left px-3 py-1.5 hover:bg-zinc-800 text-zinc-400 hover:text-rose-400 flex items-center gap-2 transition-colors"
                >
                  <X size={13} /> Exit Application
                </button>
              </div>
            )}
          </div>

          {/* Edit Menu */}
          <div className="relative">
            <button onClick={() => handleMenuClick('edit')} className={menuBtnClass(openMenu === 'edit')}>
              Edit
            </button>
            {openMenu === 'edit' && (
              <div className={menuClass}>
                <button
                  onClick={() => { clearAllImages(); setOpenMenu(null); addToast('Cleared all imported images', 'info'); }}
                  className={menuItemClass}
                >
                  Clear Images
                </button>
                <button
                  onClick={() => { resetCamera(); setOpenMenu(null); }}
                  className={menuItemClass}
                >
                  <RefreshCw size={12} className="text-zinc-500" /> Reset Viewport
                </button>
              </div>
            )}
          </div>

          {/* View Menu */}
          <div className="relative">
            <button onClick={() => handleMenuClick('view')} className={menuBtnClass(openMenu === 'view')}>
              View
            </button>
            {openMenu === 'view' && (
              <div className={menuClass}>
                <button onClick={() => { setMode('terrain'); setOpenMenu(null); }} className={menuItemClass}>
                  3D Terrain Mode
                </button>
                <button onClick={() => { setMode('pointcloud'); setOpenMenu(null); }} className={menuItemClass}>
                  Point Cloud Mode
                </button>
                <button onClick={() => { setMode('geosplatting'); setOpenMenu(null); }} className={menuItemClass}>
                  Geo Splatting Mode
                </button>
                <div className="h-px bg-zinc-800 my-1" />
                <button onClick={() => { toggleGrid(); setOpenMenu(null); }} className={menuItemClass}>
                  Toggle Ground Grid
                </button>
                <button onClick={() => { toggleWireframe(); setOpenMenu(null); }} className={menuItemClass}>
                  Toggle Wireframe
                </button>
              </div>
            )}
          </div>

          {/* Help Menu */}
          <div className="relative">
            <button onClick={() => handleMenuClick('help')} className={menuBtnClass(openMenu === 'help')}>
              Help
            </button>
            {openMenu === 'help' && (
              <div className={menuClass}>
                <button
                  onClick={() => { setSettingsModalOpen(true); setOpenMenu(null); }}
                  className={menuItemClass}
                >
                  <Sliders size={13} className="text-zinc-500" /> Preferences
                </button>
                <button
                  onClick={() => { setShortcutsModalOpen(true); setOpenMenu(null); }}
                  className={menuItemClass}
                >
                  <Keyboard size={13} className="text-zinc-500" /> Keyboard Shortcuts
                </button>
                <button
                  onClick={() => { setAboutModalOpen(true); setOpenMenu(null); }}
                  className={menuItemClass}
                >
                  <Info size={13} className="text-zinc-500" /> About Zenith
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Right: Window Controls */}
      <div className="flex items-center">
        <button
          onClick={minimizeWindow}
          title="Minimize"
          className="h-9 w-10 flex items-center justify-center text-zinc-500 hover:text-white hover:bg-zinc-800 transition-colors"
        >
          <Minus size={12} />
        </button>
        <button
          onClick={toggleMaximizeWindow}
          title="Maximize / Restore"
          className="h-9 w-10 flex items-center justify-center text-zinc-500 hover:text-white hover:bg-zinc-800 transition-colors"
        >
          <Square size={10} />
        </button>
        <button
          onClick={closeWindow}
          title="Close"
          className="h-9 w-10 flex items-center justify-center text-zinc-500 hover:text-white hover:bg-rose-700 transition-colors"
        >
          <X size={13} />
        </button>
      </div>
    </header>
  );
};
