import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { callTauriCommand, isTauri } from '../../services/tauri.service';
import { Box } from 'lucide-react';

interface TerrainViewerProps {
  glbPath: string | null;
}

export const TerrainViewer: React.FC<TerrainViewerProps> = ({ glbPath }) => {
  const canvasRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = canvasRef.current;
    if (!container || !glbPath) return;

    // ------------------------------------------------------------------ //
    // Scene setup
    // ------------------------------------------------------------------ //
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0a0a);

    const width = container.clientWidth || 400;
    const height = container.clientHeight || 300;

    const camera = new THREE.PerspectiveCamera(50, width / height, 0.01, 1000);
    camera.position.set(0, 60, 100);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    // Lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);
    const dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
    dirLight.position.set(10, 20, 10);
    scene.add(dirLight);

    // Grid helper (subtle)
    const grid = new THREE.GridHelper(200, 40, 0x222222, 0x181818);
    scene.add(grid);

    // Orbit controls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 5;
    controls.maxDistance = 500;

    // Animation loop
    let animationId = 0;
    const animate = () => {
      animationId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    // Resize handler
    const resizeObserver = new ResizeObserver(() => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // ------------------------------------------------------------------ //
    // Load the GLB
    // ------------------------------------------------------------------ //
    const loader = new GLTFLoader();

    const loadGlb = (arrayBuffer: ArrayBuffer) => {
      loader.parse(
        arrayBuffer,
        '',
        (gltf) => {
          const model = gltf.scene;
          // Auto-center and fit
          const box = new THREE.Box3().setFromObject(model);
          const center = box.getCenter(new THREE.Vector3());
          const size = box.getSize(new THREE.Vector3());
          const maxDim = Math.max(size.x, size.y, size.z);
          if (maxDim > 0) {
            const scale = 80 / maxDim;
            model.scale.setScalar(scale);
            model.position.sub(center.multiplyScalar(scale));
          }
          scene.add(model);
          controls.target.set(0, 0, 0);
          controls.update();
        },
        (err) => {
          console.error('[TerrainViewer] GLB parse error:', err);
        }
      );
    };

    if (isTauri() && glbPath) {
      callTauriCommand<number[]>('read_file_binary', { path: glbPath })
        .then((bytes) => {
          if (bytes) {
            const buffer = new Uint8Array(bytes).buffer;
            loadGlb(buffer);
          }
        })
        .catch((err) => console.error('[TerrainViewer] Failed to read GLB:', err));
    } else if (glbPath) {
      // Browser / dev — fetch as blob
      fetch(glbPath)
        .then((r) => r.arrayBuffer())
        .then(loadGlb)
        .catch((err) => console.error('[TerrainViewer] fetch error:', err));
    }

    // ------------------------------------------------------------------ //
    // Cleanup
    // ------------------------------------------------------------------ //
    return () => {
      cancelAnimationFrame(animationId);
      resizeObserver.disconnect();
      controls.dispose();
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [glbPath]);

  if (!glbPath) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-3 text-zinc-700 select-none">
        <Box size={28} className="opacity-40" />
        <span className="text-[11px] font-mono">3D terrain will appear here after generation</span>
      </div>
    );
  }

  return (
    <div className="flex-1 relative overflow-hidden">
      <div ref={canvasRef} className="w-full h-full" />
      <div className="absolute bottom-2 left-2 text-[9px] font-mono text-zinc-600 select-none pointer-events-none">
        terrain.glb
      </div>
    </div>
  );
};
