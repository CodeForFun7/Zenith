import { create } from 'zustand';
import { SatelliteImage, ImageComparisonState } from '../types/image';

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
        // Image already exists: select existing without duplicating
        return {
          selectedImageId: state.images[existingIndex].id,
        };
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
      return {
        images: remaining,
        selectedImageId: nextSelected,
      };
    });
  },

  selectImage: (id) => {
    set({ selectedImageId: id });
  },

  updateComparisonState: (partial) => {
    set((state) => ({
      comparisonState: { ...state.comparisonState, ...partial },
    }));
  },

  clearAllImages: () => {
    set({ images: [], selectedImageId: null });
  },
}));
