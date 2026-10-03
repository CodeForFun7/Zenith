import { create } from 'zustand';
import { ViewerMode, ViewerSettings, PointCloudColorMode, TerrainShading, NavigationMode, ShadingMode } from '../types/viewer';

interface ViewerState {
  settings: ViewerSettings;
  resetCameraCounter: number;
  isFullscreen: boolean;
  loadedFilePath: string | null;
  loadedFileType: 'obj' | 'glb' | 'ply' | null;

  // Actions
  setLoadedFile: (path: string | null, type: 'obj' | 'glb' | 'ply' | null) => void;
  setMode: (mode: ViewerMode) => void;
  setNavigationMode: (mode: NavigationMode) => void;
  setFlySpeed: (speed: number) => void;
  setShadingMode: (shading: ShadingMode) => void;
  toggleWireframe: () => void;
  toggleGrid: () => void;
  toggleLighting: () => void;
  setCameraProjection: (proj: 'perspective' | 'orthographic') => void;
  setReliefScale: (scale: number) => void;
  setStlThickness: (baseMm: number, maxReliefMm: number) => void;
  setTerrainShading: (shading: TerrainShading) => void;
  setPointCloudSettings: (partial: { pointSize?: number; pointDensity?: number; pointColorMode?: PointCloudColorMode }) => void;
  setSplatSettings: (partial: { splatSize?: number; splatDensity?: number; splatQuality?: 'performance' | 'balanced' | 'high' }) => void;
  setBackgroundColor: (color: string) => void;
  resetCamera: () => void;
  toggleFullscreen: () => void;
}

export const useViewerStore = create<ViewerState>((set) => ({
  settings: {
    mode: 'terrain',
    navigationMode: 'orbit',
    flySpeed: 1.0,
    shadingMode: 'flat',
    showWireframe: false,
    showGrid: true,
    showAxes: false,
    enableLighting: true,
    sunPosition: [100, 150, 100],
    cameraProjection: 'perspective',

    reliefScale: 1.8,
    stlBaseThickness: 3.5, // mm
    stlMaxRelief: 4.0, // mm
    terrainShading: 'textured',

    pointSize: 1.0,
    pointDensity: 0.85,
    pointColorMode: 'elevation',

    splatSize: 1.2,
    splatDensity: 0.9,
    splatQuality: 'balanced',

    backgroundColor: '#0d0f14',
    autoRotate: false,
  },
  resetCameraCounter: 0,
  isFullscreen: false,
  loadedFilePath: null,
  loadedFileType: null,

  setLoadedFile: (loadedFilePath, loadedFileType) => set({ loadedFilePath, loadedFileType }),

  setMode: (mode) => {
    set((state) => ({
      settings: { ...state.settings, mode },
    }));
  },

  setNavigationMode: (navigationMode) => {
    set((state) => ({
      settings: { ...state.settings, navigationMode },
    }));
  },

  setFlySpeed: (flySpeed) => {
    set((state) => ({
      settings: { ...state.settings, flySpeed },
    }));
  },

  setShadingMode: (shadingMode) => {
    set((state) => ({
      settings: { ...state.settings, shadingMode },
    }));
  },

  toggleWireframe: () => {
    set((state) => ({
      settings: { ...state.settings, showWireframe: !state.settings.showWireframe },
    }));
  },

  toggleGrid: () => {
    set((state) => ({
      settings: { ...state.settings, showGrid: !state.settings.showGrid },
    }));
  },

  toggleLighting: () => {
    set((state) => ({
      settings: { ...state.settings, enableLighting: !state.settings.enableLighting },
    }));
  },

  setCameraProjection: (proj) => {
    set((state) => ({
      settings: { ...state.settings, cameraProjection: proj },
    }));
  },

  setReliefScale: (scale) => {
    set((state) => ({
      settings: { ...state.settings, reliefScale: scale },
    }));
  },

  setStlThickness: (baseMm, maxReliefMm) => {
    set((state) => ({
      settings: {
        ...state.settings,
        stlBaseThickness: baseMm,
        stlMaxRelief: maxReliefMm,
      },
    }));
  },

  setTerrainShading: (terrainShading) => {
    set((state) => ({
      settings: { ...state.settings, terrainShading },
    }));
  },

  setPointCloudSettings: (partial) => {
    set((state) => ({
      settings: { ...state.settings, ...partial },
    }));
  },

  setSplatSettings: (partial) => {
    set((state) => ({
      settings: { ...state.settings, ...partial },
    }));
  },

  setBackgroundColor: (color) => {
    set((state) => ({
      settings: { ...state.settings, backgroundColor: color },
    }));
  },

  resetCamera: () => {
    set((state) => ({ resetCameraCounter: state.resetCameraCounter + 1 }));
  },

  toggleFullscreen: () => {
    set((state) => ({ isFullscreen: !state.isFullscreen }));
  },
}));
