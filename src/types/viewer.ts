export type ViewerMode = 'terrain' | 'pointcloud' | 'geosplatting';
export type NavigationMode = 'orbit' | 'fly' | 'street';
export type ShadingMode = 'flat' | 'smooth';

export interface ElevationMap {
  width: number;
  height: number;
  data: Float32Array;
}

export type PointCloudColorMode = 'elevation' | 'rgb' | 'normals';

export type TerrainShading = 'textured' | 'shaded' | 'elevation_colormap' | 'normals';

export interface ViewerSettings {
  mode: ViewerMode;
  navigationMode: NavigationMode;
  flySpeed: number;
  shadingMode: ShadingMode;
  showWireframe: boolean;
  showGrid: boolean;
  showAxes: boolean;
  enableLighting: boolean;
  sunPosition: [number, number, number];
  cameraProjection: 'perspective' | 'orthographic';
  
  // Relief and Mesh parameters
  reliefScale: number; // 0.1 to 5.0
  stlBaseThickness: number; // e.g. 1.0 to 10.0 mm base
  stlMaxRelief: number; // e.g. 1.0 to 15.0 mm relief
  terrainShading: TerrainShading;
  
  // Point Cloud parameters
  pointSize: number;
  pointDensity: number; // 0.1 to 1.0 (subsampling)
  pointColorMode: PointCloudColorMode;
  
  // Gaussian Splatting parameters
  splatSize: number;
  splatDensity: number;
  splatQuality: 'performance' | 'balanced' | 'high';
  
  // Viewport
  backgroundColor: string;
  autoRotate: boolean;
}

