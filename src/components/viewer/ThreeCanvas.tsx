import React, { useEffect, useRef, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { PLYLoader } from 'three/examples/jsm/loaders/PLYLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { useViewerStore } from '../../stores/viewer.store';
import { useRendererStore } from '../../stores/renderer.store';
import { useImageStore } from '../../stores/image.store';
import { useGenerationStore } from '../../stores/generation.store';
import { useUiStore } from '../../stores/ui.store';
import { ElevationMap, ShadingMode } from '../../types/viewer';
import { callTauriCommand } from '../../services/tauri.service';

const SUPPORTED_RENDERER_EXTENSIONS = new Set(['obj', 'glb', 'ply']);

function autoCenterAndFit(object: THREE.Object3D, targetSize: number = 80) {
  const box = new THREE.Box3().setFromObject(object);
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z);

  if (maxDim > 0) {
    const scale = targetSize / maxDim;
    object.scale.setScalar(scale);
    object.position.x = -center.x * scale;
    object.position.z = -center.z * scale;
    const scaledBox = new THREE.Box3().setFromObject(object);
    object.position.y = -scaledBox.min.y;
  }
}

function applyMaterialSettingsToModel(
  obj: THREE.Object3D,
  wireframe: boolean,
  shadingMode: ShadingMode
) {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        if ('wireframe' in m) (m as any).wireframe = wireframe;
        if ('flatShading' in m) {
          (m as any).flatShading = shadingMode === 'flat';
          m.needsUpdate = true;
        }
        m.side = THREE.DoubleSide;
      });
    }
  });
}

/**
 * Client-side grid triangulation: converts a THREE.Points object into a THREE.Mesh
 * with proper triangle faces. Uses XZ-plane grid binning (like the Python mesh_triangulation module).
 * This is used when loading old point-cloud-only GLBs in the "3D Render" / terrain tab.
 *
 * When `projectionTexture` is provided, the original input image is projected onto
 * the mesh via planar top-down UV mapping (XZ → UV), giving a textured 3D terrain.
 */
function triangulatePointsToMesh(
  points: THREE.Points,
  gridResolution: number = 256,
  shadingMode: ShadingMode = 'flat',
  projectionTexture: THREE.Texture | null = null
): THREE.Mesh {
  const posAttr = points.geometry.attributes.position;
  const colAttr = points.geometry.attributes.color;
  const count = posAttr.count;

  if (count < 3) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', posAttr);
    return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x38bdf8, side: THREE.DoubleSide }));
  }

  // 1. Compute bounding box in XZ
  let minX = Infinity, maxX = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }

  const rangeX = maxX - minX || 1;
  const rangeZ = maxZ - minZ || 1;
  const res = Math.min(gridResolution, Math.ceil(Math.sqrt(count)));
  const cellW = rangeX / res;
  const cellH = rangeZ / res;

  // 2. Bin points into grid cells, accumulating Y and color
  const gridY = new Float32Array(res * res);
  const gridR = new Float32Array(res * res);
  const gridG = new Float32Array(res * res);
  const gridB = new Float32Array(res * res);
  const gridCount = new Uint32Array(res * res);

  for (let i = 0; i < count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    let col = Math.floor((x - minX) / cellW);
    let row = Math.floor((z - minZ) / cellH);
    if (col >= res) col = res - 1;
    if (row >= res) row = res - 1;
    const idx = row * res + col;
    gridY[idx] += y;
    gridCount[idx]++;

    if (colAttr) {
      gridR[idx] += colAttr.getX(i);
      gridG[idx] += colAttr.getY(i);
      gridB[idx] += colAttr.getZ(i);
    }
  }

  // 3. Average grid values and map occupied cells to vertex indices
  const cellToVert = new Int32Array(res * res).fill(-1);
  let vertCount = 0;
  for (let i = 0; i < res * res; i++) {
    if (gridCount[i] > 0) {
      gridY[i] /= gridCount[i];
      gridR[i] /= gridCount[i];
      gridG[i] /= gridCount[i];
      gridB[i] /= gridCount[i];
      cellToVert[i] = vertCount++;
    }
  }

  // 4. Build vertex positions, UVs, and colors
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const colors = new Float32Array(vertCount * 3);
  const hasColors = Boolean(colAttr);

  for (let row = 0; row < res; row++) {
    for (let col = 0; col < res; col++) {
      const idx = row * res + col;
      const vi = cellToVert[idx];
      if (vi < 0) continue;

      const worldX = minX + (col + 0.5) * cellW;
      const worldZ = minZ + (row + 0.5) * cellH;

      positions[vi * 3]     = worldX;
      positions[vi * 3 + 1] = gridY[idx];
      positions[vi * 3 + 2] = worldZ;

      // Planar top-down UV projection: X → U, Z → V (normalized 0..1)
      uvs[vi * 2]     = (worldX - minX) / rangeX;
      uvs[vi * 2 + 1] = 1.0 - (worldZ - minZ) / rangeZ; // flip V for image convention

      if (hasColors) {
        colors[vi * 3]     = gridR[idx];
        colors[vi * 3 + 1] = gridG[idx];
        colors[vi * 3 + 2] = gridB[idx];
      } else {
        colors[vi * 3]     = 0.3;
        colors[vi * 3 + 1] = 0.6;
        colors[vi * 3 + 2] = 0.9;
      }
    }
  }

  // 5. Generate triangle indices
  const indices: number[] = [];
  for (let row = 0; row < res - 1; row++) {
    for (let col = 0; col < res - 1; col++) {
      const tl = cellToVert[row * res + col];
      const tr = cellToVert[row * res + col + 1];
      const bl = cellToVert[(row + 1) * res + col];
      const br = cellToVert[(row + 1) * res + col + 1];

      if (tl >= 0 && tr >= 0 && bl >= 0) indices.push(tl, bl, tr);
      if (tr >= 0 && bl >= 0 && br >= 0) indices.push(tr, bl, br);
    }
  }

  // 6. Assemble geometry
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  // 7. Material: use projected texture if available, otherwise vertex colors
  const material = new THREE.MeshStandardMaterial({
    side: THREE.DoubleSide,
    flatShading: shadingMode === 'flat',
    roughness: 0.7,
    metalness: 0.1,
  });

  if (projectionTexture) {
    material.map = projectionTexture;
    material.vertexColors = false;
  } else {
    material.vertexColors = true;
  }

  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}



function createRadialSplatTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.75)');
    grad.addColorStop(0.7, 'rgba(255, 255, 255, 0.2)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  return texture;
}

function parseGaussianSplatPLY(buffer: ArrayBuffer): THREE.BufferGeometry {
  const decoder = new TextDecoder('latin1');
  const headerSlice = new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 8192));
  const headerText = decoder.decode(headerSlice);

  const hasFdc = headerText.includes('f_dc_0');
  const loader = new PLYLoader();

  if (hasFdc) {
    loader.setCustomPropertyNameMapping({
      sh_color: ['f_dc_0', 'f_dc_1', 'f_dc_2'],
    });
  }

  let geometry: THREE.BufferGeometry;
  try {
    geometry = loader.parse(buffer);
  } catch (err) {
    console.error('Error parsing PLY with PLYLoader:', err);
    throw err;
  }

  const sh = geometry.attributes.sh_color;
  if (sh && sh.count > 0 && (!geometry.attributes.color || geometry.attributes.color.count === 0)) {
    const SH_C0 = 0.28209479177387814;
    const count = sh.count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = sh.getX(i) * SH_C0 + 0.5;
      const g = sh.getY(i) * SH_C0 + 0.5;
      const b = sh.getZ(i) * SH_C0 + 0.5;
      colors[i * 3] = Math.max(0, Math.min(1, r));
      colors[i * 3 + 1] = Math.max(0, Math.min(1, g));
      colors[i * 3 + 2] = Math.max(0, Math.min(1, b));
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }

  const col = geometry.attributes.color;
  if (col && col.count > 0) {
    let hasNegative = false;
    const sampleLimit = Math.min(col.count, 200);
    for (let i = 0; i < sampleLimit; i++) {
      if (col.getX(i) < 0 || col.getY(i) < 0 || col.getZ(i) < 0) {
        hasNegative = true;
        break;
      }
    }
    if (hasNegative) {
      const SH_C0 = 0.28209479177387814;
      const count = col.count;
      const newColors = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        newColors[i * 3] = Math.max(0, Math.min(1, col.getX(i) * SH_C0 + 0.5));
        newColors[i * 3 + 1] = Math.max(0, Math.min(1, col.getY(i) * SH_C0 + 0.5));
        newColors[i * 3 + 2] = Math.max(0, Math.min(1, col.getZ(i) * SH_C0 + 0.5));
      }
      geometry.setAttribute('color', new THREE.BufferAttribute(newColors, 3));
    }
  }

  if (!geometry.attributes.color && geometry.attributes.position) {
    const pos = geometry.attributes.position;
    const count = pos.count;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < count; i++) {
      const y = pos.getY(i);
      if (Number.isFinite(y)) {
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    const rangeY = maxY > minY ? maxY - minY : 1;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const normY = (pos.getY(i) - minY) / rangeY;
      colors[i * 3] = 0.25 + normY * 0.65;
      colors[i * 3 + 1] = 0.55 + Math.sin(normY * Math.PI) * 0.35;
      colors[i * 3 + 2] = 0.95 - normY * 0.45;
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }

  const pos = geometry.attributes.position;
  if (pos) {
    let hasInvalid = false;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
        pos.setXYZ(i, 0, 0, 0);
        hasInvalid = true;
      }
    }
    if (hasInvalid) {
      pos.needsUpdate = true;
    }
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
  }

  return geometry;
}

function createPointCloudTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 64, 64);
    const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
    gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
    gradient.addColorStop(0.75, 'rgba(255, 255, 255, 1)');
    gradient.addColorStop(0.95, 'rgba(255, 255, 255, 0.4)');
    gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  return texture;
}

let sharedPointCloudTexture: THREE.CanvasTexture | null = null;
function getPointCloudTexture(): THREE.CanvasTexture {
  if (!sharedPointCloudTexture) {
    sharedPointCloudTexture = createPointCloudTexture();
  }
  return sharedPointCloudTexture;
}

function calculateAdaptivePointSize(pointCount: number, userMultiplier: number = 1.0): number {
  const safeCount = Math.max(pointCount, 100);
  const estimatedSpacing = 80 / Math.sqrt(safeCount);
  const baseSize = Math.max(0.04, Math.min(1.2, estimatedSpacing * 0.95));
  return baseSize * (userMultiplier || 1.0);
}

function createGaussianSplatObject(geometry: THREE.BufferGeometry, splatSize: number): THREE.Points {
  const splatTexture = createRadialSplatTexture();
  const material = new THREE.PointsMaterial({
    size: (splatSize || 1.2) * 2.5,
    map: splatTexture,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    vertexColors: true,
    sizeAttenuation: true,
  });
  material.name = 'gaussiansplat';

  const pts = new THREE.Points(geometry, material);
  pts.userData.isGaussianSplat = true;
  return pts;
}

function sampleTextureToVertexColors(geometry: THREE.BufferGeometry, material: THREE.Material | THREE.Material[]): boolean {
  const mat = Array.isArray(material) ? material[0] : material;
  const map = (mat as any)?.map;
  const image = map?.image;
  const uv = geometry.attributes.uv;
  const pos = geometry.attributes.position;

  if (!uv || !image || !image.width || !image.height) {
    return false;
  }

  try {
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    ctx.drawImage(image, 0, 0);
    const imgData = ctx.getImageData(0, 0, image.width, image.height).data;

    const count = pos.count;
    const colors = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      let u = uv.getX(i);
      let v = uv.getY(i);
      u = ((u % 1) + 1) % 1;
      v = 1 - (((v % 1) + 1) % 1);

      const px = Math.min(Math.floor(u * image.width), image.width - 1);
      const py = Math.min(Math.floor(v * image.height), image.height - 1);
      const idx = (py * image.width + px) * 4;

      colors[i * 3] = imgData[idx] / 255;
      colors[i * 3 + 1] = imgData[idx + 1] / 255;
      colors[i * 3 + 2] = imgData[idx + 2] / 255;
    }

    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return true;
  } catch {
    return false;
  }
}

function convertMeshToPointCloud(mesh: THREE.Mesh, pointSize: number): THREE.Points {
  const geometry = mesh.geometry.clone();

  let hasColors = Boolean(geometry.attributes.color);
  if (!hasColors && mesh.material) {
    hasColors = sampleTextureToVertexColors(geometry, mesh.material);
  }

  if (!hasColors && geometry.attributes.position) {
    const pos = geometry.attributes.position;
    const count = pos.count;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < count; i++) {
      const y = pos.getY(i);
      if (Number.isFinite(y)) {
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    const rangeY = maxY > minY ? maxY - minY : 1;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const normY = (pos.getY(i) - minY) / rangeY;
      colors[i * 3] = 0.2 + normY * 0.7;
      colors[i * 3 + 1] = 0.5 + Math.sin(normY * Math.PI) * 0.4;
      colors[i * 3 + 2] = 0.9 - normY * 0.4;
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    hasColors = true;
  }

  const count = geometry.attributes.position?.count || 10000;
  const mat = new THREE.PointsMaterial({
    size: calculateAdaptivePointSize(count, pointSize),
    vertexColors: hasColors,
    color: hasColors ? 0xffffff : 0x38bdf8,
    map: getPointCloudTexture(),
    transparent: true,
    alphaTest: 0.05,
    depthWrite: true,
    sizeAttenuation: true,
  });
  mat.name = 'pointcloud';

  const points = new THREE.Points(geometry, mat);
  points.userData.isPointCloud = true;
  mesh.getWorldPosition(points.position);
  mesh.getWorldQuaternion(points.quaternion);
  mesh.getWorldScale(points.scale);

  return points;
}

interface TeleportState {
  isTeleporting: boolean;
  progress: number;
  duration: number;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  startTarget: THREE.Vector3;
  endTarget: THREE.Vector3;
}

export const ThreeCanvas: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const { settings, resetCameraCounter, loadedFilePath, setFlySpeed } = useViewerStore();
  const { selectedFilePath } = useRendererStore();
  const { images, selectedImageId } = useImageStore();
  const { result } = useGenerationStore();
  const { workspace } = useUiStore();

  const activeImage = images.find((i) => i.id === selectedImageId);
  const isMatchingResult = Boolean(result && activeImage && result.imageId === activeImage.id);

  const activeFilePath = workspace === 'renderer'
    ? selectedFilePath
    : (settings.mode === 'geosplatting'
        ? (activeImage?.plyPath || (isMatchingResult ? result?.plyPath : null))
        : (activeImage?.glbPath || (isMatchingResult ? result?.glbPath : null))
      ) || (loadedFilePath ? loadedFilePath : null);

  // Scene references
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const gridRef = useRef<THREE.GridHelper | null>(null);
  const dirLightRef = useRef<THREE.DirectionalLight | null>(null);
  const reticleRef = useRef<THREE.Mesh | null>(null);

  // Mesh and viewer objects
  const terrainMeshRef = useRef<THREE.Mesh | null>(null);
  const baseMeshRef = useRef<THREE.Mesh | null>(null);
  const pointCloudRef = useRef<THREE.Points | null>(null);
  const splatsGroupRef = useRef<THREE.Group | null>(null);
  const customModelRef = useRef<THREE.Object3D | null>(null);

  // Texture and elevation references
  const elevationMapRef = useRef<ElevationMap | null>(null);
  const textureRef = useRef<THREE.Texture | null>(null);

  // Navigation, keyboard & mouse tracking
  const keysPressed = useRef<Record<string, boolean>>({});
  const isDraggingRef = useRef(false);
  const prevPointerRef = useRef({ x: 0, y: 0 });
  const eulerRef = useRef(new THREE.Euler(0, 0, 0, 'YXZ'));
  const teleportRef = useRef<TeleportState>({
    isTeleporting: false,
    progress: 0,
    duration: 0.7,
    startPos: new THREE.Vector3(),
    endPos: new THREE.Vector3(),
    startTarget: new THREE.Vector3(),
    endTarget: new THREE.Vector3(),
  });

  // Pre-allocated objects reused every frame to avoid GC pressure / lag
  const sharedRaycaster = useRef(new THREE.Raycaster());
  const sharedVec2 = useRef(new THREE.Vector2());
  const sharedForward = useRef(new THREE.Vector3());
  const sharedRight = useRef(new THREE.Vector3());
  const sharedMove = useRef(new THREE.Vector3());
  const sharedRayOrigin = useRef(new THREE.Vector3());
  const sharedDownDir = useRef(new THREE.Vector3(0, -1, 0));
  const groundClampFrameSkip = useRef(0);

  // Mutable nav state snapshot updated by useEffect, read by the animation loop
  // without calling useViewerStore.getState() every frame
  const navStateRef = useRef({ navigationMode: settings.navigationMode, flySpeed: settings.flySpeed });

  // Ease function for smooth camera fly-in
  const easeOutCubic = (x: number): number => 1 - Math.pow(1 - x, 3);

  // Initialize Scene, Camera, Renderer, Controls & Reticle
  useEffect(() => {
    if (!containerRef.current) return;

    const width = containerRef.current.clientWidth;
    const height = containerRef.current.clientHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(settings.backgroundColor || '#0b0d13');
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 2000);
    camera.position.set(0, 85, 125);
    cameraRef.current = camera;
    eulerRef.current.setFromQuaternion(camera.quaternion, 'YXZ');

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    rendererRef.current = renderer;

    containerRef.current.replaceChildren(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxDistance = 600;
    controls.minDistance = 2;
    controls.target.set(0, 0, 0);
    controlsRef.current = controls;

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xfff8e7, 1.3);
    dirLight.position.set(100, 150, 100);
    dirLight.castShadow = true;
    scene.add(dirLight);
    dirLightRef.current = dirLight;

    const fillLight = new THREE.DirectionalLight(0x88aaff, 0.4);
    fillLight.position.set(-60, 40, -50);
    scene.add(fillLight);

    const hemiLight = new THREE.HemisphereLight(0xddeeff, 0x111122, 0.4);
    scene.add(hemiLight);

    // Ground Grid
    const grid = new THREE.GridHelper(160, 32, 0x38bdf8, 0x242838);
    grid.position.y = -0.1;
    scene.add(grid);
    gridRef.current = grid;

    // Street View / Click-to-Move Reticle Indicator
    const reticleGeo = new THREE.RingGeometry(0.8, 1.15, 32);
    reticleGeo.rotateX(-Math.PI / 2);
    const reticleMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthTest: false,
    });
    const reticle = new THREE.Mesh(reticleGeo, reticleMat);
    reticle.renderOrder = 9999;
    reticle.visible = false;
    scene.add(reticle);
    reticleRef.current = reticle;

    // Animation & Locomotion Loop
    let animId: number;
    let lastTime = performance.now();

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const now = performance.now();
      const delta = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      const { navigationMode: navMode, flySpeed } = navStateRef.current;

      // 1. Teleportation / Camera fly-in animation
      if (teleportRef.current.isTeleporting) {
        const tp = teleportRef.current;
        tp.progress += delta / tp.duration;
        const t = easeOutCubic(Math.min(1.0, tp.progress));

        camera.position.lerpVectors(tp.startPos, tp.endPos, t);
        controls.target.lerpVectors(tp.startTarget, tp.endTarget, t);

        if (navMode !== 'orbit') {
          const lookDir = sharedForward.current;
          lookDir.copy(tp.endTarget).sub(camera.position).normalize();
          if (lookDir.lengthSq() > 0.001) {
            eulerRef.current.y = Math.atan2(-lookDir.x, -lookDir.z);
            eulerRef.current.x = Math.asin(Math.max(-0.95, Math.min(0.95, lookDir.y)));
            camera.quaternion.setFromEuler(eulerRef.current);
          }
        }

        if (tp.progress >= 1.0) {
          tp.isTeleporting = false;
          camera.position.copy(tp.endPos);
          controls.target.copy(tp.endTarget);
        }
      }
      // 2. First-Person Fly & Street View Locomotion
      else if (navMode === 'fly' || navMode === 'street') {
        const keys = keysPressed.current;
        const isShift = keys['ShiftLeft'] || keys['ShiftRight'];
        const baseSpeed = (navMode === 'street' ? 12 : 24) * (flySpeed || 1.0);
        const moveSpeed = (isShift ? 2.5 : 1.0) * baseSpeed;

        const forward = sharedForward.current.set(0, 0, -1).applyQuaternion(camera.quaternion);
        const right = sharedRight.current.set(1, 0, 0).applyQuaternion(camera.quaternion);

        if (navMode === 'street') {
          forward.y = 0;
          forward.normalize();
          right.y = 0;
          right.normalize();
        }

        const move = sharedMove.current.set(0, 0, 0);
        if (keys['KeyW'] || keys['ArrowUp']) move.add(forward);
        if (keys['KeyS'] || keys['ArrowDown']) move.sub(forward);
        if (keys['KeyD'] || keys['ArrowRight']) move.add(right);
        if (keys['KeyA'] || keys['ArrowLeft']) move.sub(right);

        if (navMode === 'fly') {
          if (keys['KeyE'] || keys['Space']) move.y += 1;
          if (keys['KeyQ']) move.y -= 1;
        }

        if (move.lengthSq() > 0) {
          move.normalize();
          camera.position.addScaledVector(move, moveSpeed * delta);
          controls.target.copy(camera.position).addScaledVector(forward, 25);
        }

        // Street View: ground-clamping, throttled to every 4th frame to avoid lag
        if (navMode === 'street') {
          groundClampFrameSkip.current++;
          if (groundClampFrameSkip.current >= 4) {
            groundClampFrameSkip.current = 0;

            const rayOrigin = sharedRayOrigin.current.copy(camera.position);
            rayOrigin.y += 35;
            sharedRaycaster.current.set(rayOrigin, sharedDownDir.current);

            const targets: THREE.Object3D[] = [];
            if (customModelRef.current) targets.push(customModelRef.current);
            if (terrainMeshRef.current) targets.push(terrainMeshRef.current);

            if (targets.length > 0) {
              const hits = sharedRaycaster.current.intersectObjects(targets, true);
              if (hits.length > 0) {
                const groundY = hits[0].point.y;
                const targetEyeY = groundY + 2.2;
                camera.position.y += (targetEyeY - camera.position.y) * 0.25;
              }
            }
          }
        }
      } else {
        // Orbit mode default update
        controls.update();
      }

      renderer.render(scene, camera);
    };
    animate();

    // Resize Observer
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width: w, height: h } = entry.contentRect;
        if (w > 0 && h > 0) {
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        }
      }
    });
    resizeObserver.observe(containerRef.current);

    // Global Keyboard Listeners for Locomotion
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['input', 'textarea'].includes((e.target as HTMLElement)?.tagName?.toLowerCase())) return;
      keysPressed.current[e.code] = true;
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      keysPressed.current[e.code] = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      renderer.dispose();
      controls.dispose();
    };
  }, []);

  // Sync navigation mode with OrbitControls and navStateRef
  useEffect(() => {
    navStateRef.current = { navigationMode: settings.navigationMode, flySpeed: settings.flySpeed };
    if (controlsRef.current && cameraRef.current) {
      if (settings.navigationMode === 'orbit') {
        controlsRef.current.enabled = true;
      } else {
        controlsRef.current.enabled = false;
        eulerRef.current.setFromQuaternion(cameraRef.current.quaternion, 'YXZ');
      }
    }
    if (reticleRef.current) {
      reticleRef.current.visible = false;
    }
  }, [settings.navigationMode, settings.flySpeed]);

  // Handle Reset Camera trigger
  useEffect(() => {
    if (cameraRef.current && controlsRef.current) {
      cameraRef.current.position.set(0, 85, 125);
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
      eulerRef.current.setFromQuaternion(cameraRef.current.quaternion, 'YXZ');
      teleportRef.current.isTeleporting = false;
    }
  }, [resetCameraCounter]);

  // Handle Grid and Lighting visibility
  useEffect(() => {
    if (gridRef.current) {
      gridRef.current.visible = settings.showGrid;
    }
    if (dirLightRef.current) {
      dirLightRef.current.intensity = settings.enableLighting ? 1.3 : 0.2;
    }
  }, [settings.showGrid, settings.enableLighting]);

  // Update background color in realtime
  useEffect(() => {
    if (sceneRef.current) {
      sceneRef.current.background = new THREE.Color(settings.backgroundColor || '#0b0d13');
    }
  }, [settings.backgroundColor]);

  // Clear all rendered objects from scene
  const clearRenderedObjects = () => {
    const scene = sceneRef.current;
    if (!scene) return;

    if (customModelRef.current) {
      scene.remove(customModelRef.current);
      customModelRef.current.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mesh = child as THREE.Mesh;
          mesh.geometry?.dispose();
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach((m) => m.dispose());
          } else {
            mesh.material?.dispose();
          }
        }
      });
      customModelRef.current = null;
    }

    if (terrainMeshRef.current) {
      scene.remove(terrainMeshRef.current);
      terrainMeshRef.current.geometry.dispose();
      terrainMeshRef.current = null;
    }
    if (baseMeshRef.current) {
      scene.remove(baseMeshRef.current);
      baseMeshRef.current.geometry.dispose();
      baseMeshRef.current = null;
    }
    if (pointCloudRef.current) {
      scene.remove(pointCloudRef.current);
      pointCloudRef.current.geometry.dispose();
      pointCloudRef.current = null;
    }
    if (splatsGroupRef.current) {
      scene.remove(splatsGroupRef.current);
      splatsGroupRef.current = null;
    }
  };

  // Rebuild terrain geometry from cached elevation data and texture
  const rebuildTerrainFromCache = () => {
    const scene = sceneRef.current;
    const elev = elevationMapRef.current;
    if (!scene || !elev) return;

    if (terrainMeshRef.current) {
      scene.remove(terrainMeshRef.current);
      terrainMeshRef.current.geometry.dispose();
      terrainMeshRef.current = null;
    }
    if (baseMeshRef.current) {
      scene.remove(baseMeshRef.current);
      baseMeshRef.current.geometry.dispose();
      baseMeshRef.current = null;
    }
    if (pointCloudRef.current) {
      scene.remove(pointCloudRef.current);
      pointCloudRef.current.geometry.dispose();
      pointCloudRef.current = null;
    }
    if (splatsGroupRef.current) {
      scene.remove(splatsGroupRef.current);
      splatsGroupRef.current = null;
    }

    const segments = elev.width;
    const size = 100;
    const reliefMult = settings.reliefScale * 14;
    const baseFloor = settings.stlBaseThickness;

    // 1. TERRAIN MESH
    const geometry = new THREE.PlaneGeometry(size, size, segments - 1, segments - 1);
    geometry.rotateX(-Math.PI / 2);

    const pos = geometry.attributes.position;
    const colors = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i++) {
      const xIndex = i % segments;
      const yIndex = Math.floor(i / segments);
      const e = elev.data[yIndex * segments + xIndex];
      pos.setY(i, e * reliefMult + baseFloor);

      colors[i * 3] = e;
      colors[i * 3 + 1] = Math.max(0, 1 - Math.abs(e - 0.5) * 2);
      colors[i * 3 + 2] = 1 - e;
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.computeVertexNormals();

    let material: THREE.Material;
    if (settings.terrainShading === 'textured' && textureRef.current) {
      material = new THREE.MeshStandardMaterial({
        map: textureRef.current,
        wireframe: settings.showWireframe,
        flatShading: settings.shadingMode === 'flat',
        side: THREE.DoubleSide,
        roughness: 0.8,
        metalness: 0.1,
      });
    } else if (settings.terrainShading === 'elevation_colormap') {
      material = new THREE.MeshStandardMaterial({
        vertexColors: true,
        wireframe: settings.showWireframe,
        flatShading: settings.shadingMode === 'flat',
        side: THREE.DoubleSide,
        roughness: 0.7,
      });
    } else if (settings.terrainShading === 'normals') {
      material = new THREE.MeshNormalMaterial({
        wireframe: settings.showWireframe,
        side: THREE.DoubleSide,
      });
    } else {
      material = new THREE.MeshStandardMaterial({
        color: 0x9ca3af,
        wireframe: settings.showWireframe,
        flatShading: settings.shadingMode === 'flat',
        side: THREE.DoubleSide,
        roughness: 0.6,
      });
    }

    const terrainMesh = new THREE.Mesh(geometry, material);
    terrainMesh.castShadow = true;
    terrainMesh.receiveShadow = true;
    terrainMeshRef.current = terrainMesh;

    // 2. BASE FLOOR BOX
    const baseGeo = new THREE.BoxGeometry(size, baseFloor, size);
    baseGeo.translate(0, baseFloor / 2, 0);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x1e222d,
      roughness: 0.9,
      wireframe: settings.showWireframe,
    });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.receiveShadow = true;
    baseMeshRef.current = baseMesh;

    // 3. POINT CLOUD
    const ptCount = Math.floor(pos.count * settings.pointDensity);
    const ptPositions = new Float32Array(ptCount * 3);
    const ptColors = new Float32Array(ptCount * 3);

    for (let i = 0; i < ptCount; i++) {
      const srcIdx = Math.floor((i / ptCount) * pos.count);
      ptPositions[i * 3] = pos.getX(srcIdx);
      ptPositions[i * 3 + 1] = pos.getY(srcIdx);
      ptPositions[i * 3 + 2] = pos.getZ(srcIdx);

      const e = (pos.getY(srcIdx) - baseFloor) / reliefMult;
      if (settings.pointColorMode === 'elevation') {
        ptColors[i * 3] = Math.min(1, e * 1.5);
        ptColors[i * 3 + 1] = Math.max(0, 1 - Math.abs(e - 0.5) * 2);
        ptColors[i * 3 + 2] = Math.max(0, 1 - e);
      } else {
        ptColors[i * 3] = 0.8;
        ptColors[i * 3 + 1] = 0.85;
        ptColors[i * 3 + 2] = 0.9;
      }
    }

    const ptGeo = new THREE.BufferGeometry();
    ptGeo.setAttribute('position', new THREE.BufferAttribute(ptPositions, 3));
    ptGeo.setAttribute('color', new THREE.BufferAttribute(ptColors, 3));

    const ptMat = new THREE.PointsMaterial({
      size: settings.pointSize,
      vertexColors: true,
      sizeAttenuation: true,
    });
    const pointCloud = new THREE.Points(ptGeo, ptMat);
    pointCloudRef.current = pointCloud;

    // 4. GEO SPLATTING
    const splatsGroup = new THREE.Group();
    const splatParticleCount = Math.floor(6000 * settings.splatDensity);
    const splatTexture = createRadialSplatTexture();

    const splatPositions = new Float32Array(splatParticleCount * 3);
    const splatColors = new Float32Array(splatParticleCount * 3);

    for (let i = 0; i < splatParticleCount; i++) {
      const srcIdx = Math.floor((i / splatParticleCount) * pos.count);
      splatPositions[i * 3] = pos.getX(srcIdx) + (Math.random() - 0.5) * 0.8;
      splatPositions[i * 3 + 1] = pos.getY(srcIdx);
      splatPositions[i * 3 + 2] = pos.getZ(srcIdx) + (Math.random() - 0.5) * 0.8;

      const e = (pos.getY(srcIdx) - baseFloor) / reliefMult;
      splatColors[i * 3] = 0.5 + e * 0.5;
      splatColors[i * 3 + 1] = 0.4 + e * 0.4;
      splatColors[i * 3 + 2] = 0.3 + e * 0.3;
    }

    const splatGeo = new THREE.BufferGeometry();
    splatGeo.setAttribute('position', new THREE.BufferAttribute(splatPositions, 3));
    splatGeo.setAttribute('color', new THREE.BufferAttribute(splatColors, 3));

    const splatMat = new THREE.PointsMaterial({
      size: settings.splatSize * 3.5,
      map: splatTexture,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      vertexColors: true,
    });
    const splatPoints = new THREE.Points(splatGeo, splatMat);
    splatsGroup.add(splatPoints);
    splatsGroupRef.current = splatsGroup;

    if (settings.mode === 'terrain') {
      scene.add(terrainMesh);
      scene.add(baseMesh);
    } else if (settings.mode === 'pointcloud') {
      scene.add(pointCloud);
    } else if (settings.mode === 'geosplatting') {
      scene.add(splatsGroup);
    }
  };

  // Main file and model loading effect
  useEffect(() => {
    let isCancelled = false;

    const loadTarget = async () => {
      const scene = sceneRef.current;
      if (!scene) return;

      const fileExt = activeFilePath ? activeFilePath.split('.').pop()?.toLowerCase() ?? '' : '';

      if (workspace === 'renderer' || activeFilePath) {
        if (!activeFilePath || !SUPPORTED_RENDERER_EXTENSIONS.has(fileExt)) {
          clearRenderedObjects();
          elevationMapRef.current = null;
          textureRef.current = null;
          return;
        }

        clearRenderedObjects();
        elevationMapRef.current = null;
        textureRef.current = null;

        try {
          const bytes = await callTauriCommand<number[]>('read_file_binary', { path: activeFilePath });
          if (!bytes || isCancelled) return;
          const uint8 = new Uint8Array(bytes);
          const buffer = uint8.buffer.slice(uint8.byteOffset, uint8.byteOffset + uint8.byteLength);

          let loadedObject: THREE.Object3D | null = null;

          if (fileExt === 'obj') {
            const loader = new OBJLoader();
            const text = new TextDecoder().decode(uint8);
            const obj = loader.parse(text);
            obj.traverse((child) => {
              if ((child as THREE.Mesh).isMesh) {
                const mesh = child as THREE.Mesh;
                mesh.castShadow = true;
                mesh.receiveShadow = true;
                mesh.material = new THREE.MeshStandardMaterial({
                  color: 0x9ca3af,
                  roughness: 0.6,
                  metalness: 0.1,
                  flatShading: settings.shadingMode === 'flat',
                  wireframe: settings.showWireframe,
                  side: THREE.DoubleSide,
                });
              }
            });
            loadedObject = obj;
          } else if (fileExt === 'glb') {
            // Parse GLB first, then do async post-processing outside the callback
            const loader = new GLTFLoader();
            const gltf = await new Promise<{ scene: THREE.Object3D; hasMesh: boolean }>((resolve, reject) => {
              loader.parse(
                buffer,
                '',
                (gltfResult) => {
                  let hasMesh = false;

                  gltfResult.scene.traverse((child) => {
                    if ((child as THREE.Mesh).isMesh) {
                      hasMesh = true;
                      const mesh = child as THREE.Mesh;
                      mesh.castShadow = true;
                      mesh.receiveShadow = true;
                      if (!mesh.geometry.attributes.normal) {
                        mesh.geometry.computeVertexNormals();
                      }
                      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
                      mats.forEach((m) => {
                        m.side = THREE.DoubleSide;
                        if ('flatShading' in m) {
                          (m as any).flatShading = settings.shadingMode === 'flat';
                          m.needsUpdate = true;
                        }
                      });
                    } else if ((child as THREE.Points).isPoints) {
                      const pts = child as THREE.Points;
                      const hasColors = Boolean(pts.geometry.attributes.color);
                      const count = pts.geometry.attributes.position?.count || 100000;
                      pts.material = new THREE.PointsMaterial({
                        size: calculateAdaptivePointSize(count, settings.pointSize),
                        vertexColors: hasColors,
                        color: hasColors ? 0xffffff : 0x38bdf8,
                        map: getPointCloudTexture(),
                        transparent: true,
                        alphaTest: 0.05,
                        depthWrite: true,
                        sizeAttenuation: true,
                      });
                      pts.userData.isPointCloud = true;
                    }
                  });

                  resolve({ scene: gltfResult.scene, hasMesh });
                },
                reject
              );
            });

            if (isCancelled) return;

            // Decide what to render based on mode and content
            if (settings.mode === 'pointcloud') {
              if (gltf.hasMesh) {
                const pointsGroup = new THREE.Group();
                gltf.scene.traverse((child) => {
                  if ((child as THREE.Mesh).isMesh) {
                    const pts = convertMeshToPointCloud(child as THREE.Mesh, settings.pointSize);
                    pointsGroup.add(pts);
                  } else if ((child as THREE.Points).isPoints) {
                    pointsGroup.add((child as THREE.Points).clone());
                  }
                });
                loadedObject = pointsGroup;
              } else {
                loadedObject = gltf.scene;
              }
            } else {
              // 3D Render / terrain tab
              if (gltf.hasMesh) {
                loadedObject = gltf.scene;
              } else {
                // Point-cloud-only GLB → triangulate into mesh + project input image as texture
                console.log('[ThreeCanvas] Point-cloud GLB detected, triangulating to mesh…');

                // Load the original input image as a texture for projection
                let projectionTex: THREE.Texture | null = null;
                const imgUrl = activeImage?.url;
                const imgPath = activeImage?.path;

                if (imgUrl || imgPath) {
                  try {
                    // Try reading via Tauri IPC first (reliable for local files)
                    if (imgPath) {
                      const imgBytes = await callTauriCommand<number[]>('read_file_binary', { path: imgPath });
                      if (imgBytes && imgBytes.length > 0) {
                        const imgUint8 = new Uint8Array(imgBytes);
                        const ext = imgPath.toLowerCase().split('.').pop() || 'png';
                        const mimeMap: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', tiff: 'image/tiff' };
                        const mimeType = mimeMap[ext] || 'image/png';
                        const blob = new Blob([imgUint8], { type: mimeType });
                        const blobUrl = URL.createObjectURL(blob);
                        projectionTex = await new Promise<THREE.Texture | null>((resolveTex) => {
                          const htmlImg = new Image();
                          htmlImg.crossOrigin = 'anonymous';
                          htmlImg.onload = () => {
                            const tex = new THREE.Texture(htmlImg);
                            tex.colorSpace = THREE.SRGBColorSpace;
                            tex.needsUpdate = true;
                            URL.revokeObjectURL(blobUrl);
                            resolveTex(tex);
                          };
                          htmlImg.onerror = () => {
                            URL.revokeObjectURL(blobUrl);
                            resolveTex(null);
                          };
                          htmlImg.src = blobUrl;
                        });
                      }
                    }
                    // Fallback: use the convertFileSrc / data URL
                    if (!projectionTex && imgUrl) {
                      projectionTex = await new Promise<THREE.Texture | null>((resolveTex) => {
                        const htmlImg = new Image();
                        htmlImg.crossOrigin = 'anonymous';
                        htmlImg.onload = () => {
                          const tex = new THREE.Texture(htmlImg);
                          tex.colorSpace = THREE.SRGBColorSpace;
                          tex.needsUpdate = true;
                          resolveTex(tex);
                        };
                        htmlImg.onerror = () => {
                          console.warn('[ThreeCanvas] Failed to load texture from URL, using vertex colors');
                          resolveTex(null);
                        };
                        htmlImg.src = imgUrl;
                      });
                    }
                  } catch (texErr) {
                    console.warn('[ThreeCanvas] Texture loading failed, falling back to vertex colors:', texErr);
                  }
                }

                if (isCancelled) return;

                if (projectionTex) {
                  console.log('[ThreeCanvas] Input image loaded, projecting texture onto mesh');
                  textureRef.current = projectionTex;
                }

                const meshGroup = new THREE.Group();
                gltf.scene.traverse((child) => {
                  if ((child as THREE.Points).isPoints) {
                    const triMesh = triangulatePointsToMesh(
                      child as THREE.Points,
                      256,
                      settings.shadingMode,
                      projectionTex
                    );
                    meshGroup.add(triMesh);
                  }
                });
                loadedObject = meshGroup.children.length > 0 ? meshGroup : gltf.scene;
              }
            }
          } else if (fileExt === 'ply') {
            const splatGeometry = parseGaussianSplatPLY(buffer);
            const splatPoints = createGaussianSplatObject(splatGeometry, settings.splatSize);
            loadedObject = splatPoints;
          }

          if (loadedObject && !isCancelled) {
            autoCenterAndFit(loadedObject, 80);
            applyMaterialSettingsToModel(loadedObject, settings.showWireframe, settings.shadingMode);
            scene.add(loadedObject);
            customModelRef.current = loadedObject;

            if (controlsRef.current && cameraRef.current) {
              const scaledBox = new THREE.Box3().setFromObject(loadedObject);
              const centerY = (scaledBox.max.y + scaledBox.min.y) / 2;
              controlsRef.current.target.set(0, centerY, 0);
              cameraRef.current.position.set(0, centerY + 45, 85);
              controlsRef.current.update();
              eulerRef.current.setFromQuaternion(cameraRef.current.quaternion, 'YXZ');
            }
          }
        } catch (err) {
          console.error(`Failed to load ${fileExt.toUpperCase()} file:`, err);
        }
        return;
      }

      clearRenderedObjects();
      elevationMapRef.current = null;
      textureRef.current = null;
    };

    loadTarget();

    return () => {
      isCancelled = true;
    };
  }, [activeFilePath, settings.mode, activeImage?.id, activeImage?.glbPath, activeImage?.plyPath, workspace]);

  // Update wireframe and shading on custom 3D model
  useEffect(() => {
    if (customModelRef.current) {
      applyMaterialSettingsToModel(customModelRef.current, settings.showWireframe, settings.shadingMode);
    }
  }, [settings.showWireframe, settings.shadingMode]);

  // Update Point Cloud size in realtime
  useEffect(() => {
    if (customModelRef.current) {
      customModelRef.current.traverse((child) => {
        if ((child as THREE.Points).isPoints) {
          const pts = child as THREE.Points;
          if (pts.material instanceof THREE.PointsMaterial && (pts.userData.isPointCloud || pts.material.name === 'pointcloud')) {
            const count = pts.geometry.attributes.position?.count || 100000;
            pts.material.size = calculateAdaptivePointSize(count, settings.pointSize);
            pts.material.needsUpdate = true;
          }
        }
      });
    }
  }, [settings.pointSize]);

  // Update Gaussian Splat size in realtime
  useEffect(() => {
    if (customModelRef.current) {
      customModelRef.current.traverse((child) => {
        if ((child as THREE.Points).isPoints) {
          const pts = child as THREE.Points;
          if (pts.material instanceof THREE.PointsMaterial && (pts.userData.isGaussianSplat || pts.material.name === 'gaussiansplat')) {
            pts.material.size = (settings.splatSize || 1.2) * 2.5;
            pts.material.needsUpdate = true;
          }
        }
      });
    }
  }, [settings.splatSize]);

  // Re-run terrain rebuild whenever terrain settings change
  useEffect(() => {
    if (elevationMapRef.current) {
      rebuildTerrainFromCache();
    }
  }, [
    settings.mode,
    settings.reliefScale,
    settings.stlBaseThickness,
    settings.stlMaxRelief,
    settings.terrainShading,
    settings.shadingMode,
    settings.showWireframe,
    settings.pointSize,
    settings.pointDensity,
    settings.pointColorMode,
    settings.splatSize,
    settings.splatDensity,
  ]);

  // Raycast helper to find surface intersection (reuses pre-allocated objects)
  const raycastSurface = useCallback((clientX: number, clientY: number) => {
    if (!containerRef.current || !cameraRef.current) return null;
    const rect = containerRef.current.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * 2 - 1;
    const y = -((clientY - rect.top) / rect.height) * 2 + 1;

    sharedVec2.current.set(x, y);
    sharedRaycaster.current.setFromCamera(sharedVec2.current, cameraRef.current);

    const candidates: THREE.Object3D[] = [];
    if (customModelRef.current) candidates.push(customModelRef.current);
    if (terrainMeshRef.current) candidates.push(terrainMeshRef.current);

    if (candidates.length === 0) return null;
    const hits = sharedRaycaster.current.intersectObjects(candidates, true);
    return hits.length > 0 ? hits[0] : null;
  }, []);

  // Pointer event handlers for Flythrough / Street View
  const handlePointerDown = (e: React.PointerEvent) => {
    if (settings.navigationMode !== 'orbit') {
      isDraggingRef.current = true;
      prevPointerRef.current = { x: e.clientX, y: e.clientY };
    }
  };

  const lastReticleRaycast = useRef(0);
  const reticleUpVector = useRef(new THREE.Vector3(0, 1, 0));

  const handlePointerMove = (e: React.PointerEvent) => {
    if (isDraggingRef.current && settings.navigationMode !== 'orbit' && cameraRef.current) {
      const deltaX = e.clientX - prevPointerRef.current.x;
      const deltaY = e.clientY - prevPointerRef.current.y;
      prevPointerRef.current = { x: e.clientX, y: e.clientY };

      const sensitivity = 0.003;
      eulerRef.current.y -= deltaX * sensitivity;
      eulerRef.current.x = Math.max(-Math.PI / 2 + 0.05, Math.min(Math.PI / 2 - 0.05, eulerRef.current.x - deltaY * sensitivity));
      cameraRef.current.quaternion.setFromEuler(eulerRef.current);
    }

    // Update ground reticle on hover — throttled to max once per 80ms
    if (reticleRef.current && (settings.navigationMode === 'street' || settings.navigationMode === 'fly')) {
      const now = performance.now();
      if (now - lastReticleRaycast.current < 80) return;
      lastReticleRaycast.current = now;

      const hit = raycastSurface(e.clientX, e.clientY);
      if (hit && hit.face) {
        reticleRef.current.position.copy(hit.point).addScaledVector(hit.face.normal, 0.08);
        reticleRef.current.quaternion.setFromUnitVectors(reticleUpVector.current, hit.face.normal);
        reticleRef.current.visible = true;
      } else {
        reticleRef.current.visible = false;
      }
    }
  };

  const handlePointerUp = () => {
    isDraggingRef.current = false;
  };

  // Double-Click Teleportation (Google Street View / Earth style fly-to)
  const handleDoubleClick = (e: React.MouseEvent) => {
    const hit = raycastSurface(e.clientX, e.clientY);
    if (hit && cameraRef.current && controlsRef.current) {
      const startPos = cameraRef.current.position.clone();
      const eyeHeight = settings.navigationMode === 'street' ? 2.2 : 6.0;
      const normal = hit.face ? hit.face.normal : new THREE.Vector3(0, 1, 0);
      const endPos = hit.point.clone().addScaledVector(normal, eyeHeight);
      const endTarget = hit.point.clone();

      teleportRef.current = {
        isTeleporting: true,
        progress: 0,
        duration: 0.8,
        startPos,
        endPos,
        startTarget: controlsRef.current.target.clone(),
        endTarget,
      };
    }
  };

  // Mouse wheel: dynamically adjusts fly speed in Fly/Street mode
  const handleWheel = (e: React.WheelEvent) => {
    if (settings.navigationMode === 'fly' || settings.navigationMode === 'street') {
      const delta = -Math.sign(e.deltaY) * 0.2;
      const nextSpeed = Math.max(0.2, Math.min(6.0, settings.flySpeed + delta));
      setFlySpeed(Math.round(nextSpeed * 10) / 10);
    }
  };

  return (
    <div className="relative w-full h-full min-h-0 overflow-hidden select-none">
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onDoubleClick={handleDoubleClick}
        onWheel={handleWheel}
        tabIndex={0}
        className={`w-full h-full outline-none ${
          settings.navigationMode === 'street'
            ? 'cursor-crosshair'
            : settings.navigationMode === 'fly'
            ? 'cursor-move'
            : 'cursor-grab active:cursor-grabbing'
        }`}
      />
    </div>
  );
};
