import React, { useEffect, useRef } from 'react';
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
import { extractElevationFromImage, ElevationMap } from '../../utils/geometry.utils';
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

function applyWireframeToModel(obj: THREE.Object3D, wireframe: boolean) {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => {
          if ('wireframe' in m) (m as any).wireframe = wireframe;
        });
      } else if (mesh.material && 'wireframe' in mesh.material) {
        (mesh.material as any).wireframe = wireframe;
      }
    }
  });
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

  // If Gaussian Splat spherical harmonics properties exist, map them to custom attribute 'sh_color'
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

  // Process Spherical Harmonics -> RGB colors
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

  // If color exists, check for negative spherical harmonic values that might have been parsed directly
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

  // If no colors at all, generate smooth elevation gradient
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

  // Sanitize positions against any NaNs or Infinities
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

  // If no vertex colors, try sampling material texture map
  let hasColors = Boolean(geometry.attributes.color);
  if (!hasColors && mesh.material) {
    hasColors = sampleTextureToVertexColors(geometry, mesh.material);
  }

  // If still no colors, generate elevation colors based on Y coordinate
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


export const ThreeCanvas: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const { settings, resetCameraCounter, loadedFilePath } = useViewerStore();
  const { selectedFilePath } = useRendererStore();
  const { images, selectedImageId } = useImageStore();
  const { result } = useGenerationStore();
  const { workspace } = useUiStore();

  const activeFilePath =
    loadedFilePath ||
    selectedFilePath ||
    (result
      ? settings.mode === 'geosplatting'
        ? result.plyPath || result.glbPath
        : result.glbPath || result.plyPath
      : null);
  const activeImage = images.find((i) => i.id === selectedImageId);

  // Keep references to scene objects
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const gridRef = useRef<THREE.GridHelper | null>(null);
  const dirLightRef = useRef<THREE.DirectionalLight | null>(null);

  // Mesh and viewer objects
  const terrainMeshRef = useRef<THREE.Mesh | null>(null);
  const baseMeshRef = useRef<THREE.Mesh | null>(null);
  const pointCloudRef = useRef<THREE.Points | null>(null);
  const splatsGroupRef = useRef<THREE.Group | null>(null);
  const customModelRef = useRef<THREE.Object3D | null>(null);

  // Texture and elevation references
  const elevationMapRef = useRef<ElevationMap | null>(null);
  const textureRef = useRef<THREE.Texture | null>(null);

  // Initialize Scene, Camera, Renderer, Controls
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
    controls.minDistance = 10;
    controls.target.set(0, 0, 0);
    controlsRef.current = controls;

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.45);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
    dirLight.position.set(100, 150, 100);
    dirLight.castShadow = true;
    scene.add(dirLight);
    dirLightRef.current = dirLight;

    const hemiLight = new THREE.HemisphereLight(0xddeeff, 0x111122, 0.4);
    scene.add(hemiLight);

    // Ground Grid
    const grid = new THREE.GridHelper(160, 32, 0x38bdf8, 0x242838);
    grid.position.y = -0.1;
    scene.add(grid);
    gridRef.current = grid;

    // Animation Loop
    let animId: number;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();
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

    return () => {
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      renderer.dispose();
      controls.dispose();
    };
  }, []);

  // Handle Reset Camera trigger
  useEffect(() => {
    if (cameraRef.current && controlsRef.current) {
      cameraRef.current.position.set(0, 85, 125);
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
    }
  }, [resetCameraCounter]);

  // Handle Grid and Lighting visibility
  useEffect(() => {
    if (gridRef.current) {
      gridRef.current.visible = settings.showGrid;
    }
    if (dirLightRef.current) {
      dirLightRef.current.intensity = settings.enableLighting ? 1.2 : 0.2;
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

    // Clean up previous terrain objects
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

      // Color mapping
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
        roughness: 0.8,
        metalness: 0.1,
      });
    } else if (settings.terrainShading === 'elevation_colormap') {
      material = new THREE.MeshStandardMaterial({
        vertexColors: true,
        wireframe: settings.showWireframe,
        roughness: 0.7,
      });
    } else if (settings.terrainShading === 'normals') {
      material = new THREE.MeshNormalMaterial({
        wireframe: settings.showWireframe,
      });
    } else {
      material = new THREE.MeshStandardMaterial({
        color: 0x9ca3af,
        wireframe: settings.showWireframe,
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

    const splatCanvas = document.createElement('canvas');
    splatCanvas.width = 64;
    splatCanvas.height = 64;
    const sCtx = splatCanvas.getContext('2d')!;
    const grad = sCtx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.7)');
    grad.addColorStop(0.8, 'rgba(255, 255, 255, 0.15)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    sCtx.fillStyle = grad;
    sCtx.fillRect(0, 0, 64, 64);
    const splatTexture = new THREE.CanvasTexture(splatCanvas);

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

      // In Renderer workspace: strictly support only .obj, .glb, and .ply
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
            // .obj: 3D mesh via OBJLoader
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
                  wireframe: settings.showWireframe,
                });
              }
            });
            loadedObject = obj;
          } else if (fileExt === 'glb') {
            // .glb: Rendered strictly as Point Cloud in the 3D viewport
            const loader = new GLTFLoader();
            await new Promise<void>((resolve, reject) => {
              loader.parse(
                buffer,
                '',
                (gltf) => {
                  const pointsGroup = new THREE.Group();
                  const pointTexture = getPointCloudTexture();

                  gltf.scene.traverse((child) => {
                    if ((child as THREE.Points).isPoints) {
                      const pts = child as THREE.Points;
                      const hasColors = Boolean(pts.geometry.attributes.color);
                      const count = pts.geometry.attributes.position?.count || 100000;
                      const mat = new THREE.PointsMaterial({
                        size: calculateAdaptivePointSize(count, settings.pointSize),
                        vertexColors: hasColors,
                        color: hasColors ? 0xffffff : 0x38bdf8,
                        map: pointTexture,
                        transparent: true,
                        alphaTest: 0.05,
                        depthWrite: true,
                        sizeAttenuation: true,
                      });
                      mat.name = 'pointcloud';
                      const ptsClone = pts.clone();
                      ptsClone.material = mat;
                      ptsClone.userData.isPointCloud = true;
                      pointsGroup.add(ptsClone);
                    } else if ((child as THREE.LineSegments).isLineSegments || (child as THREE.Line).isLine) {
                      const line = child as THREE.Line;
                      const hasColors = Boolean(line.geometry.attributes.color);
                      const origMat = Array.isArray(line.material) ? line.material[0] : line.material;
                      const lineMat = new THREE.LineBasicMaterial({
                        vertexColors: hasColors,
                        color: hasColors ? 0xffffff : ((origMat as any)?.color ?? 0xeab308),
                        linewidth: 2,
                      });
                      const lineClone = line.clone();
                      lineClone.material = lineMat;
                      pointsGroup.add(lineClone);
                    } else if ((child as THREE.Mesh).isMesh) {
                      const mesh = child as THREE.Mesh;
                      const points = convertMeshToPointCloud(mesh, settings.pointSize);
                      pointsGroup.add(points);
                    }
                  });

                  loadedObject = pointsGroup.children.length > 0 ? pointsGroup : gltf.scene;
                  resolve();
                },
                reject
              );
            });
          } else if (fileExt === 'ply') {
            // .ply: Gaussian Splat via Gaussian Splat renderer
            const splatGeometry = parseGaussianSplatPLY(buffer);
            const splatPoints = createGaussianSplatObject(splatGeometry, settings.splatSize);
            loadedObject = splatPoints;
          }

          if (loadedObject && !isCancelled) {
            autoCenterAndFit(loadedObject, 80);
            applyWireframeToModel(loadedObject, settings.showWireframe);
            scene.add(loadedObject);
            customModelRef.current = loadedObject;

            if (controlsRef.current && cameraRef.current) {
              const scaledBox = new THREE.Box3().setFromObject(loadedObject);
              const centerY = (scaledBox.max.y + scaledBox.min.y) / 2;
              controlsRef.current.target.set(0, centerY, 0);
              cameraRef.current.position.set(0, centerY + 45, 85);
              controlsRef.current.update();
            }
          }
        } catch (err) {
          console.error(`Failed to load ${fileExt.toUpperCase()} file:`, err);
        }
        return;
      }

      // Generator workspace fallback (when viewing imported satellite images)
      if (activeImage) {
        const imageUrl = activeImage.depthUrl || activeImage.url;
        if (imageUrl) {
          clearRenderedObjects();
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => {
            if (isCancelled) return;
            const tex = new THREE.Texture(img);
            tex.needsUpdate = true;
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.wrapS = THREE.ClampToEdgeWrapping;
            tex.wrapT = THREE.ClampToEdgeWrapping;
            textureRef.current = tex;

            const elev = extractElevationFromImage(img, 128, 128);
            elevationMapRef.current = elev;
            rebuildTerrainFromCache();
          };
          img.src = imageUrl;
          return;
        }
      }

      // Clear everything if no file/image
      clearRenderedObjects();
      elevationMapRef.current = null;
      textureRef.current = null;
    };

    loadTarget();

    return () => {
      isCancelled = true;
    };
  }, [activeFilePath, settings.mode, activeImage?.url, activeImage?.depthUrl, result?.id, workspace]);

  // Update wireframe on custom 3D model
  useEffect(() => {
    if (customModelRef.current) {
      applyWireframeToModel(customModelRef.current, settings.showWireframe);
    }
  }, [settings.showWireframe]);

  // Update Point Cloud size in realtime on custom models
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
    settings.showWireframe,
    settings.pointSize,
    settings.pointDensity,
    settings.pointColorMode,
    settings.splatSize,
    settings.splatDensity,
  ]);

  return (
    <div className="relative w-full h-full min-h-0 overflow-hidden select-none">
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
    </div>
  );
};
