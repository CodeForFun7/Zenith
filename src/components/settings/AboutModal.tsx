import React from 'react';
import { useUiStore } from '../../stores/ui.store';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';

export const AboutModal: React.FC = () => {
  const { isAboutModalOpen, setAboutModalOpen } = useUiStore();

  return (
    <Modal
      isOpen={isAboutModalOpen}
      onClose={() => setAboutModalOpen(false)}
      title="About Zenith"
      subtitle="Version 1.0.0 (x86_64-pc-windows-msvc)"
      maxWidth="max-w-md"
    >
      <div className="space-y-4 text-xs text-zinc-300">
        <div className="flex items-center gap-3 p-3 rounded bg-[#161924] border border-[#262c3d]">
          <div className="w-10 h-10 rounded bg-[#12141c] border border-zinc-700/60 flex items-center justify-center p-1.5 shadow-inner">
            <img src="/icon.png" alt="Zenith Logo" className="w-full h-full object-contain" />
          </div>
          <div>
            <h4 className="font-semibold text-zinc-100 text-sm">Zenith Workstation</h4>
            <p className="text-[11px] text-zinc-400">Desktop 3D Reconstruction from Optical & Satellite Imagery</p>
          </div>
        </div>

        <div className="space-y-1.5 text-[11px] text-zinc-400 p-2.5 rounded bg-[#0d0f15] border border-[#1d2230]">
          <div>Tauri Core: v2.11 (Native Rust IPC)</div>
          <div>React Frontend: v19.2 + TypeScript + Tailwind CSS</div>
          <div>3D Viewport: WebGL2 + Three.js + OrbitControls</div>
          <div>Foundation Models: Depth Anything V2, Depth Anything V3, Depth Anything Fine-Tuned</div>
          <div>Geospatial Support: GeoTIFF, PNG, JPEG, WEBP</div>
        </div>

        <p className="text-[11px] text-zinc-400 leading-relaxed">
          Engineered for precision geomorphological analysis, digital elevation modeling (DEM), and continuous 3D topographic visualization.
        </p>

        <div className="flex justify-end pt-2 border-t border-[#1e2330]">
          <Button size="sm" onClick={() => setAboutModalOpen(false)}>
            Close
          </Button>
        </div>
      </div>
    </Modal>
  );
};
