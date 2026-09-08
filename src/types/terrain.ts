export interface TerrainMeshData {
  vertices: Float32Array;
  indices: Uint32Array;
  uvs: Float32Array;
  normals: Float32Array;
  widthSegments: number;
  heightSegments: number;
  minElevation: number;
  maxElevation: number;
}

export interface PointCloudData {
  positions: Float32Array;
  colors: Float32Array;
  elevations: Float32Array;
  count: number;
}

export interface GaussianSplatData {
  positions: Float32Array;
  rotations: Float32Array;
  scales: Float32Array;
  colors: Float32Array;
  opacities: Float32Array;
  count: number;
}
