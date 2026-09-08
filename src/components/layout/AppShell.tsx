import React, { useEffect } from 'react';
import { TopBar } from './TopBar';
import { Sidebar } from './Sidebar';
import { MainWorkspace } from './MainWorkspace';
import { ToastContainer } from '../ui/Toast';
import { GenerationProgress } from '../generation/GenerationProgress';
import { ModelManagerModal } from '../models/ModelManagerModal';
import { ExportDialog } from '../export/ExportDialog';
import { SettingsModal } from '../settings/SettingsModal';
import { ShortcutsModal } from '../settings/ShortcutsModal';
import { AboutModal } from '../settings/AboutModal';
import { useImageStore } from '../../stores/image.store';
import { useGenerationStore } from '../../stores/generation.store';
import { useViewerStore } from '../../stores/viewer.store';
import { useUiStore } from '../../stores/ui.store';

export const AppShell: React.FC = () => {
  const { initializePresets } = useImageStore();
  const { startGeneration } = useGenerationStore();
  const { resetCamera, toggleGrid, toggleWireframe, toggleLighting, toggleFullscreen } = useViewerStore();
  const { setExportModalOpen, setShortcutsModalOpen } = useUiStore();

  // Initialize demo presets on mount so workspace is pre-populated with satellite data
  useEffect(() => {
    initializePresets();
  }, [initializePresets]);

  // Global Desktop Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if user is typing in an input
      if ((e.target as HTMLElement).tagName === 'INPUT' || (e.target as HTMLElement).tagName === 'TEXTAREA') {
        return;
      }

      if (e.key === ' ' && !e.repeat) {
        e.preventDefault();
        startGeneration();
      } else if (e.key === 'r' || e.key === 'R') {
        resetCamera();
      } else if (e.key === 'g' || e.key === 'G') {
        toggleGrid();
      } else if (e.key === 'w' || e.key === 'W') {
        toggleWireframe();
      } else if (e.key === 'l' || e.key === 'L') {
        toggleLighting();
      } else if (e.key === 'f' || e.key === 'F') {
        toggleFullscreen();
      } else if (e.key === '?' || (e.ctrlKey && e.key === '/')) {
        setShortcutsModalOpen(true);
      } else if (e.ctrlKey && (e.key === 'e' || e.key === 'E')) {
        e.preventDefault();
        setExportModalOpen(true);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    startGeneration,
    resetCamera,
    toggleGrid,
    toggleWireframe,
    toggleLighting,
    toggleFullscreen,
    setShortcutsModalOpen,
    setExportModalOpen,
  ]);

  return (
    <div className="h-screen w-screen flex flex-col bg-zinc-950 text-zinc-100 overflow-hidden font-sans select-none">
      {/* Custom Desktop Titlebar */}
      <TopBar />

      {/* Main Body: Sidebar + MainWorkspace */}
      <div className="flex-1 flex min-h-0 min-w-0 overflow-hidden">
        <Sidebar />
        <MainWorkspace />
      </div>

      {/* Generation Status & Progress Overlay */}
      <GenerationProgress />

      {/* Modals and Dialogs */}
      <ModelManagerModal />
      <ExportDialog />
      <SettingsModal />
      <ShortcutsModal />
      <AboutModal />

      {/* Non-intrusive Toast Notifications */}
      <ToastContainer />
    </div>
  );
};
