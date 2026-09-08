/**
 * Geometry and Procedural Heightmap Utilities
 */

export interface ElevationMap {
  width: number;
  height: number;
  data: Float32Array; // 0.0 to 1.0 normalized elevation
}

/**
 * Generate a procedural realistic alpine/crater terrain elevation map
 * used for instant satellite mock demo presets.
 */
export function generateProceduralTerrain(width: number, height: number, preset: 'crater' | 'alpine' | 'canyon' = 'alpine'): ElevationMap {
  const data = new Float32Array(width * height);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const u = (x / width) * 2 - 1;
      const v = (y / height) * 2 - 1;
      const dist = Math.sqrt(u * u + v * v);
      let elev = 0;

      if (preset === 'crater') {
        // Central depression with jagged rim
        const rim = Math.exp(-Math.pow((dist - 0.5) * 6, 2)) * 0.8;
        const floor = Math.max(0, 0.2 - dist * 0.1);
        const noise = (Math.sin(u * 12) * Math.cos(v * 12) * 0.08) +
                      (Math.sin(u * 28 + 1) * Math.cos(v * 32) * 0.03);
        elev = Math.max(0.02, rim + floor + noise);
      } else if (preset === 'canyon') {
        // Meandering trench
        const river = Math.sin(u * 3) * 0.3;
        const canyonDist = Math.abs(v - river);
        const wall = Math.tanh(canyonDist * 5) * 0.7;
        const plateau = (Math.sin(u * 6) + Math.cos(v * 6)) * 0.08;
        elev = Math.max(0.05, wall + plateau);
      } else {
        // Alpine mountain ridge
        const ridge1 = Math.abs(Math.sin(u * 3 + v * 2)) * 0.5;
        const ridge2 = Math.sin(u * 6 - v * 4) * 0.25;
        const peak = Math.exp(-(dist * 1.8)) * 0.5;
        const micro = (Math.sin(u * 24) * Math.cos(v * 24)) * 0.04;
        elev = Math.max(0.02, (ridge1 + ridge2 + peak + micro) * (1 - dist * 0.4));
      }

      data[y * width + x] = Math.min(1.0, Math.max(0.0, elev));
    }
  }

  return { width, height, data };
}

/**
 * Extracts elevation map from an image element or canvas using grayscale brightness
 */
export function extractElevationFromImage(
  img: HTMLImageElement,
  targetWidth: number = 256,
  targetHeight: number = 256
): ElevationMap {
  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return generateProceduralTerrain(targetWidth, targetHeight);
  }

  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
  const imgData = ctx.getImageData(0, 0, targetWidth, targetHeight).data;
  const data = new Float32Array(targetWidth * targetHeight);

  for (let i = 0; i < data.length; i++) {
    const r = imgData[i * 4];
    const g = imgData[i * 4 + 1];
    const b = imgData[i * 4 + 2];
    // Luminance formula
    data[i] = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0;
  }

  return { width: targetWidth, height: targetHeight, data };
}

/**
 * Generates an OBJ string representation of the 3D terrain
 */
export function exportTerrainToOBJ(
  elevation: ElevationMap,
  reliefScale: number,
  baseThickness: number
): string {
  const { width, height, data } = elevation;
  const lines: string[] = ['# Zenith TerrainForge 3D Export', '# Dimensions: ' + width + 'x' + height];

  const scaleX = 100 / width;
  const scaleZ = 100 / height;

  // Vertices
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const vx = (x - width / 2) * scaleX;
      const vy = (data[y * width + x] * reliefScale * 15) + baseThickness;
      const vz = (y - height / 2) * scaleZ;
      lines.push(`v ${vx.toFixed(3)} ${vy.toFixed(3)} ${vz.toFixed(3)}`);
    }
  }

  // Texture UVs
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      lines.push(`vt ${(x / (width - 1)).toFixed(4)} ${(1 - y / (height - 1)).toFixed(4)}`);
    }
  }

  // Faces (triangles)
  for (let y = 0; y < height - 1; y++) {
    for (let x = 0; x < width - 1; x++) {
      const v1 = y * width + x + 1;
      const v2 = y * width + (x + 1) + 1;
      const v3 = (y + 1) * width + x + 1;
      const v4 = (y + 1) * width + (x + 1) + 1;

      // Triangle 1 & 2 (vertex/uv)
      lines.push(`f ${v1}/${v1} ${v2}/${v2} ${v3}/${v3}`);
      lines.push(`f ${v2}/${v2} ${v4}/${v4} ${v3}/${v3}`);
    }
  }

  return lines.join('\n');
}

/**
 * Generates an ASCII PLY format string for point clouds
 */
export function exportPointCloudToPLY(
  elevation: ElevationMap,
  reliefScale: number
): string {
  const { width, height, data } = elevation;
  const count = width * height;
  const header = [
    'ply',
    'format ascii 1.0',
    'comment Zenith TerrainForge Point Cloud',
    `element vertex ${count}`,
    'property float x',
    'property float y',
    'property float z',
    'property uchar red',
    'property uchar green',
    'property uchar blue',
    'end_header',
  ].join('\n');

  const rows: string[] = [header];
  const scaleX = 100 / width;
  const scaleZ = 100 / height;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const e = data[y * width + x];
      const vx = ((x - width / 2) * scaleX).toFixed(2);
      const vy = (e * reliefScale * 15).toFixed(2);
      const vz = ((y - height / 2) * scaleZ).toFixed(2);

      // Colormap coloring
      const r = Math.floor(e * 255);
      const g = Math.floor((1 - Math.abs(e - 0.5) * 2) * 255);
      const b = Math.floor((1 - e) * 255);

      rows.push(`${vx} ${vy} ${vz} ${r} ${g} ${b}`);
    }
  }

  return rows.join('\n');
}
