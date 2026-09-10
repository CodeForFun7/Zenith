import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { PLYLoader } from 'three/examples/jsm/loaders/PLYLoader.js';
import { callTauriCommand, isTauri } from '../../services/tauri.service';
import { Sparkles } from 'lucide-react';

interface PointCloudViewerProps {
  plyPath: string | null;
}

export const PointCloudViewer: React.FC<PointCloudViewerProps> = ({ plyPath }) => {
  const canvasRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = canvasRef.current;
    if (!container || !plyPath) return;

    // ------------------------------------------------------------------ //
    // Scene setup
    // ------------------------------------------------------------------ //
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060606);

    const width = container.clientWidth || 400;
    const height = container.clientHeight || 300;

    const camera = new THREE.PerspectiveCamera(50, width / height, 0.001, 500);
    camera.position.set(0, 0.5, 1.5);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    // Orbit controls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.05;
    controls.maxDistance = 100;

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
    // Load the PLY
    // ------------------------------------------------------------------ //
    const loader = new PLYLoader();

    const buildPointCloud = (geometry: THREE.BufferGeometry) => {
      // Auto-center
      geometry.computeBoundingBox();
      const box = geometry.boundingBox!;
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      geometry.translate(-center.x, -center.y, -center.z);

      // Scale to fit
      const maxDim = Math.max(size.x, size.y, size.z);
      const targetSize = 1.0;
      const scale = maxDim > 0 ? targetSize / maxDim : 1;

      // Point material — use vertex colours if present
      const hasColor = geometry.hasAttribute('color');
      const material = new THREE.PointsMaterial({
        size: 0.003 * scale,
        vertexColors: hasColor,
        color: hasColor ? undefined : new THREE.Color(0x88ccff),
        sizeAttenuation: true,
      });

      const points = new THREE.Points(geometry, material);
      points.scale.setScalar(scale);
      scene.add(points);

      controls.target.set(0, 0, 0);
      camera.position.set(0, 0, targetSize * 1.5);
      controls.update();
    };

    const loadPly = (buffer: ArrayBuffer) => {
      const geometry = loader.parse(buffer);
      buildPointCloud(geometry);
    };

    if (isTauri() && plyPath) {
      callTauriCommand<number[]>('read_file_binary', { path: plyPath })
        .then((bytes) => {
          if (bytes) {
            const buffer = new Uint8Array(bytes).buffer;
            loadPly(buffer);
          }
        })
        .catch((err) => console.error('[PointCloudViewer] Failed to read PLY:', err));
    } else if (plyPath) {
      fetch(plyPath)
        .then((r) => r.arrayBuffer())
        .then(loadPly)
        .catch((err) => console.error('[PointCloudViewer] fetch error:', err));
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
  }, [plyPath]);

  if (!plyPath) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-3 text-zinc-700 select-none">
        <Sparkles size={28} className="opacity-40" />
        <span className="text-[11px] font-mono">Point cloud will appear here after generation</span>
      </div>
    );
  }

  return (
    <div className="flex-1 relative overflow-hidden">
      <div ref={canvasRef} className="w-full h-full" />
      <div className="absolute bottom-2 left-2 text-[9px] font-mono text-zinc-600 select-none pointer-events-none">
        terrain.ply
      </div>
    </div>
  );
};
