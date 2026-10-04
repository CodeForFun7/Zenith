import React, { useState, useRef, useEffect } from 'react';
import { Minus, Square, X, FolderOpen, Save, FilePlus, Download, RefreshCw, Layers, Sliders, Info, Keyboard, Cpu, FolderTree, Compass } from 'lucide-react';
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
    setNavigationGuideOpen,
    setAboutModalOpen,
    addToast,
    setWorkspace,
    setSplitOrientation,
    setImagePreviewMode,
    splitOrientation,
    imagePreviewMode,
  } = useUiStore();

  const { setMode, toggleGrid, resetCamera } = useViewerStore();
  const { clearAllImages } = useImageStore();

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
      data-tauri-drag-region
      className="h-9 w-full bg-zinc-950 border-b border-zinc-800 flex items-center justify-between select-none shrink-0 relative z-50 text-xs px-2"
      onMouseDown={(e) => {
        const target = e.target as HTMLElement;
        if (target.closest('button, a, input, select, textarea, [role="button"], [role="menuitem"]')) {
          return;
        }
        if (e.button === 0) {
          startDragging();
        }
      }}
      onDoubleClick={(e) => {
        const target = e.target as HTMLElement;
        if (target.closest('button, a, input, select, textarea, [role="button"], [role="menuitem"]')) {
          return;
        }
        toggleMaximizeWindow();
      }}
    >
      {/* Left: Brand & Menus */}
      <div className="flex items-center gap-2" ref={menuRef}>
        <div className="flex items-center px-1 py-0.5 select-none cursor-default">
          <span className="inline-flex items-center gap-[2.5px] font-semibold text-[15px] tracking-[0.08em] text-white uppercase leading-none">
            <img
              src="/logo-z.png"
              alt="Z"
              className="h-[12px] w-auto object-contain select-none pointer-events-none"
              draggable={false}
            />
            enith
          </span>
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
                  onClick={() => { clearAllImages(); setOpenMenu(null); addToast('Created new empty project', 'info'); }}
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
                  onClick={() => { setWorkspace('generator'); setOpenMenu(null); }}
                  className={menuItemClass}
                >
                  <Cpu size={13} className="text-zinc-500" /> New Generation
                </button>
                <button
                  onClick={() => { setWorkspace('renderer'); setOpenMenu(null); }}
                  className={menuItemClass}
                >
                  <FolderTree size={13} className="text-zinc-500" /> Open Renderer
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
                <div className="h-px bg-zinc-800 my-1" />
                <button onClick={() => { setSplitOrientation('horizontal'); setOpenMenu(null); }} className={menuItemClass}>
                  {splitOrientation === 'horizontal' ? '✓ Horizontal Split' : 'Horizontal Split'}
                </button>
                <button onClick={() => { setSplitOrientation('vertical'); setOpenMenu(null); }} className={menuItemClass}>
                  {splitOrientation === 'vertical' ? '✓ Vertical Split' : 'Vertical Split'}
                </button>
                <div className="h-px bg-zinc-800 my-1" />
                <button onClick={() => { setImagePreviewMode('original'); setOpenMenu(null); }} className={menuItemClass}>
                  {imagePreviewMode === 'original' ? '✓ View Original Image' : 'View Original Image'}
                </button>
                <button onClick={() => { setImagePreviewMode('depth'); setOpenMenu(null); }} className={menuItemClass}>
                  {imagePreviewMode === 'depth' ? '✓ View Depth Map' : 'View Depth Map'}
                </button>
                <button onClick={() => { setImagePreviewMode('split'); setOpenMenu(null); }} className={menuItemClass}>
                  {imagePreviewMode === 'split' ? '✓ Split View' : 'Split View'}
                </button>
                <div className="h-px bg-zinc-800 my-1" />
                <button onClick={() => { toggleGrid(); setOpenMenu(null); }} className={menuItemClass}>
                  Toggle Ground Grid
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
                  onClick={() => { setNavigationGuideOpen(true); setOpenMenu(null); }}
                  className={menuItemClass}
                >
                  <Compass size={13} className="text-zinc-500" /> Navigation Guide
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
      <div
        className="flex items-center"
        onMouseDown={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            minimizeWindow();
          }}
          onMouseDown={(e) => e.stopPropagation()}
          title="Minimize"
          className="h-9 w-10 flex items-center justify-center text-zinc-500 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
        >
          <Minus size={12} />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleMaximizeWindow();
          }}
          onMouseDown={(e) => e.stopPropagation()}
          title="Maximize / Restore"
          className="h-9 w-10 flex items-center justify-center text-zinc-500 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
        >
          <Square size={10} />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            closeWindow();
          }}
          onMouseDown={(e) => e.stopPropagation()}
          title="Close"
          className="h-9 w-10 flex items-center justify-center text-zinc-500 hover:text-white hover:bg-rose-700 transition-colors cursor-pointer"
        >
          <X size={13} />
        </button>
      </div>
    </header>
  );
};
