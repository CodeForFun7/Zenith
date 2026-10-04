import React, { useEffect } from 'react';
import { TopBar } from './TopBar';
import { Sidebar } from './Sidebar';
import { MainWorkspace } from './MainWorkspace';
import { RendererWorkspace } from '../renderer/RendererWorkspace';
import { ToastContainer } from '../ui/Toast';
import { GenerationProgress } from '../generation/GenerationProgress';
import { ModelManagerModal } from '../models/ModelManagerModal';
import { ExportDialog } from '../export/ExportDialog';
import { SettingsModal } from '../settings/SettingsModal';
import { ShortcutsModal } from '../settings/ShortcutsModal';
import { NavigationGuideModal } from '../settings/NavigationGuideModal';
import { AboutModal } from '../settings/AboutModal';
import { useGenerationStore } from '../../stores/generation.store';
import { useViewerStore } from '../../stores/viewer.store';
import { useUiStore } from '../../stores/ui.store';
import { useModelStore } from '../../stores/model.store';

export const AppShell: React.FC = () => {
  const { startGeneration } = useGenerationStore();
  const { resetCamera, toggleGrid, toggleWireframe, toggleLighting, toggleFullscreen } = useViewerStore();
  const { setExportModalOpen, setShortcutsModalOpen, workspace } = useUiStore();
  const { refreshAllStatus } = useModelStore();

  useEffect(() => { refreshAllStatus(); }, [refreshAllStatus]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === 'INPUT' || (e.target as HTMLElement).tagName === 'TEXTAREA') return;
      const key = e.key.toLowerCase();
      const code = e.code;
      const navMode = useViewerStore.getState().settings.navigationMode;
      if (e.key === ' ' && !e.repeat) {
        if (navMode === 'orbit') {
          e.preventDefault();
          startGeneration();
        }
      }
      else if (key === 'r' || code === 'KeyR') resetCamera();
      else if (key === 'g' || code === 'KeyG') toggleGrid();
      else if (key === 'm' || code === 'KeyM') toggleWireframe();
      else if (key === 'l' || code === 'KeyL') toggleLighting();
      else if ((key === 'f' || code === 'KeyF') && workspace !== 'renderer') toggleFullscreen();
      else if (e.key === '?' || (e.ctrlKey && e.key === '/')) setShortcutsModalOpen(true);
      else if (e.ctrlKey && (key === 'e' || code === 'KeyE')) { e.preventDefault(); setExportModalOpen(true); }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [startGeneration, resetCamera, toggleGrid, toggleWireframe, toggleLighting, toggleFullscreen, setShortcutsModalOpen, setExportModalOpen, workspace]);

  return (
    <div className="h-screen w-screen flex flex-col bg-zinc-950 text-zinc-100 overflow-hidden font-sans select-none">
      <TopBar />
      <div className="flex-1 flex min-h-0 min-w-0 overflow-hidden relative z-0">
        {workspace === 'generator' ? (
          <>
            <Sidebar />
            <MainWorkspace />
          </>
        ) : (
          <RendererWorkspace />
        )}
      </div>
      <GenerationProgress />
      <ModelManagerModal />
      <ExportDialog />
      <SettingsModal />
      <ShortcutsModal />
      <NavigationGuideModal />
      <AboutModal />
      <ToastContainer />
    </div>
  );
};
