import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { useViewerStore } from '../../stores/viewer.store';
import { useImageStore } from '../../stores/image.store';
import { useGenerationStore } from '../../stores/generation.store';
import { generateProceduralTerrain } from '../../utils/geometry.utils';

export const ThreeCanvas: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const { settings, resetCameraCounter } = useViewerStore();
  const { images, selectedImageId } = useImageStore();
  const { result } = useGenerationStore();

  const activeImage = images.find((i) => i.id === selectedImageId) || images[0];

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

  // Texture references
  const textureRef = useRef<THREE.Texture | null>(null);

  // Initialize Scene, Camera, Renderer, Controls
  useEffect(() => {
    if (!containerRef.current) return;

    const width = containerRef.current.clientWidth;
    const height = containerRef.current.clientHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0b0d13');
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 2000);
    camera.position.set(0, 85, 125);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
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

  // Load Satellite Image Texture
  useEffect(() => {
    if (!activeImage || !activeImage.url) return;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const tex = new THREE.Texture(img);
      tex.needsUpdate = true;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      textureRef.current = tex;

      // Force update geometry with new texture
      rebuildGeometry();
    };
    img.src = activeImage.url;
  }, [activeImage?.url]);

  // Rebuild 3D Terrain, Point Cloud, and Splatting Geometry
  const rebuildGeometry = () => {
    const scene = sceneRef.current;
    if (!scene) return;

    // Remove existing meshes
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

    const segments = 128;
    const size = 100;
    const elev = generateProceduralTerrain(segments, segments, 'alpine');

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

    // Material based on settings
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
      // Solid grey clay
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

    // 2. STL BASE FLOOR BOX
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

    // 4. GEO SPLATTING (GAUSSIAN SPLAT PARTICLES)
    const splatsGroup = new THREE.Group();
    const splatParticleCount = Math.floor(6000 * settings.splatDensity);

    // Create a circular gaussian splat canvas texture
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

    // Attach active mode to scene
    if (settings.mode === 'terrain') {
      scene.add(terrainMesh);
      scene.add(baseMesh);
    } else if (settings.mode === 'pointcloud') {
      scene.add(pointCloud);
    } else if (settings.mode === 'geosplatting') {
      scene.add(splatsGroup);
    }
  };

  // Re-run whenever settings change
  useEffect(() => {
    rebuildGeometry();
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
    result?.id,
  ]);

  return (
    <div className="relative w-full h-full min-h-0 overflow-hidden select-none">
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
    </div>
  );
};
