export interface SatelliteImage {
  id: string;
  name: string;
  url: string;
  /** Absolute filesystem path — required for real inference, absent for preset/data-URL images */
  path?: string;
  depthUrl?: string;
  glbPath?: string;
  plyPath?: string;
  sizeBytes: number;
  width: number;
  height: number;
  format: 'png' | 'jpg' | 'jpeg' | 'tiff' | 'webp';
  timestamp: number;
  status: 'ready' | 'processing' | 'processed' | 'error';
  metadata?: {
    camera?: string;
    gsdMeters?: number; // Ground Sampling Distance
    elevationRange?: [number, number]; // [min, max] meters
    coordinates?: string;
    captureDate?: string;
  };
}

export interface ImageComparisonState {
  splitPosition: number; // 0 to 100 percentage
  zoomLevel: number;
  panOffset: { x: number; y: number };
  activeMode: 'split' | 'original' | 'depth';
  invertDepth: boolean;
}
