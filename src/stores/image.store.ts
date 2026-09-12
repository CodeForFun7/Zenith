import { create } from 'zustand';
import { SatelliteImage, ImageComparisonState } from '../types/image';
import { useViewerStore } from './viewer.store';

interface ImageState {
  images: SatelliteImage[];
  selectedImageId: string | null;
  comparisonState: ImageComparisonState;
  
  // Actions
  initializePresets: () => void;
  addImage: (image: SatelliteImage) => void;
  updateImage: (id: string, partial: Partial<SatelliteImage>) => void;
  removeImage: (id: string) => void;
  selectImage: (id: string) => void;
  updateComparisonState: (partial: Partial<ImageComparisonState>) => void;
  clearAllImages: () => void;
}

export const useImageStore = create<ImageState>((set, _get) => ({
  images: [],
  selectedImageId: null,
  comparisonState: {
    splitPosition: 50,
    zoomLevel: 100,
    panOffset: { x: 0, y: 0 },
    activeMode: 'split',
    invertDepth: false,
  },

  initializePresets: () => {
    // Demo presets removed
  },

  addImage: (image) => {
    set((state) => {
      const existingIndex = state.images.findIndex(
        (img) =>
          img.name.toLowerCase().trim() === image.name.toLowerCase().trim() ||
          (img.url && image.url && img.url === image.url)
      );
      if (existingIndex !== -1) {
        const existing = state.images[existingIndex];
        if (existing.glbPath) {
          useViewerStore.getState().setLoadedFile(existing.glbPath, 'glb');
        } else {
          useViewerStore.getState().setLoadedFile(null, null);
        }
        return {
          selectedImageId: existing.id,
        };
      }
      if (image.glbPath) {
        useViewerStore.getState().setLoadedFile(image.glbPath, 'glb');
      } else {
        useViewerStore.getState().setLoadedFile(null, null);
      }
      return {
        images: [image, ...state.images],
        selectedImageId: image.id,
      };
    });
  },

  updateImage: (id, partial) => {
    set((state) => ({
      images: state.images.map((img) => (img.id === id ? { ...img, ...partial } : img)),
    }));
  },

  removeImage: (id) => {
    set((state) => {
      const remaining = state.images.filter((img) => img.id !== id);
      const nextSelected = state.selectedImageId === id
        ? (remaining.length > 0 ? remaining[0].id : null)
        : state.selectedImageId;
      if (!nextSelected) {
        useViewerStore.getState().setLoadedFile(null, null);
      } else {
        const nextImg = remaining.find((img) => img.id === nextSelected);
        if (nextImg?.glbPath) {
          useViewerStore.getState().setLoadedFile(nextImg.glbPath, 'glb');
        } else {
          useViewerStore.getState().setLoadedFile(null, null);
        }
      }
      return {
        images: remaining,
        selectedImageId: nextSelected,
      };
    });
  },

  selectImage: (id) => {
    set({ selectedImageId: id });
    const target = _get().images.find((img) => img.id === id);
    if (target?.glbPath) {
      useViewerStore.getState().setLoadedFile(target.glbPath, 'glb');
    } else {
      useViewerStore.getState().setLoadedFile(null, null);
    }
  },

  updateComparisonState: (partial) => {
    set((state) => ({
      comparisonState: { ...state.comparisonState, ...partial },
    }));
  },

  clearAllImages: () => {
    useViewerStore.getState().setLoadedFile(null, null);
    set({ images: [], selectedImageId: null });
  },
}));
