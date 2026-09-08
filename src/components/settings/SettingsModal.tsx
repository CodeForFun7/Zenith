import React, { useState } from 'react';
import { useUiStore } from '../../stores/ui.store';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';

export const SettingsModal: React.FC = () => {
  const { isSettingsModalOpen, setSettingsModalOpen, addToast } = useUiStore();

  const [backend, setBackend] = useState('CUDA 12.4');
  const [precision, setPrecision] = useState('FP16 (Recommended)');
  const [maxTileSize, setMaxTileSize] = useState('4096 × 4096');
  const [cacheDir, setCacheDir] = useState('C:\\Users\\User\\.cache\\terrainforge');

  const handleSave = () => {
    addToast('Preferences saved successfully', 'success');
    setSettingsModalOpen(false);
  };

  return (
    <Modal
      isOpen={isSettingsModalOpen}
      onClose={() => setSettingsModalOpen(false)}
      title="Preferences & Acceleration"
      subtitle="Configure compute acceleration backends, caching, and model precision"
      maxWidth="max-w-lg"
    >
      <div className="space-y-4">
        {/* Backend compute */}
        <div className="space-y-1.5">
          <label className="text-zinc-300 font-medium">Hardware Inference Backend</label>
          <select
            value={backend}
            onChange={(e) => setBackend(e.target.value)}
            className="w-full bg-[#151822] text-zinc-200 border border-[#262c3d] rounded p-2 text-xs font-mono outline-none"
          >
            <option value="CUDA 12.4">CUDA 12.4 (NVIDIA TensorRT Cores)</option>
            <option value="DirectML">DirectML (Windows DirectX 12 Generic)</option>
            <option value="CPU-AVX512">CPU Only (AVX-512 / OpenVINO)</option>
          </select>
        </div>

        {/* Tensor Precision */}
        <div className="space-y-1.5">
          <label className="text-zinc-300 font-medium">Inference Tensor Precision</label>
          <select
            value={precision}
            onChange={(e) => setPrecision(e.target.value)}
            className="w-full bg-[#151822] text-zinc-200 border border-[#262c3d] rounded p-2 text-xs font-mono outline-none"
          >
            <option value="FP16 (Recommended)">FP16 Half Precision (2x Speed, Low VRAM)</option>
            <option value="BF16">BF16 Bfloat16 Precision</option>
            <option value="FP32">FP32 Full Precision (Max Spatial Accuracy)</option>
          </select>
        </div>

        {/* Max Resolution */}
        <div className="space-y-1.5">
          <label className="text-zinc-300 font-medium">Max Satellite Tile Dimension</label>
          <select
            value={maxTileSize}
            onChange={(e) => setMaxTileSize(e.target.value)}
            className="w-full bg-[#151822] text-zinc-200 border border-[#262c3d] rounded p-2 text-xs font-mono outline-none"
          >
            <option value="2048 × 2048">2048 × 2048 px (Fastest)</option>
            <option value="4096 × 4096">4096 × 4096 px (Standard Ortho)</option>
            <option value="8192 × 8192">8192 × 8192 px (Extreme Resolution)</option>
          </select>
        </div>

        {/* Cache path */}
        <div className="space-y-1.5">
          <label className="text-zinc-300 font-medium">Model Cache & Scratch Storage</label>
          <input
            type="text"
            value={cacheDir}
            onChange={(e) => setCacheDir(e.target.value)}
            className="w-full bg-[#151822] text-zinc-200 border border-[#262c3d] rounded p-2 text-xs font-mono outline-none"
          />
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-2 pt-2 border-t border-[#1e2330]">
          <Button size="sm" variant="ghost" onClick={() => setSettingsModalOpen(false)}>
            Cancel
          </Button>
          <Button size="sm" variant="primary" onClick={handleSave}>
            Save Preferences
          </Button>
        </div>
      </div>
    </Modal>
  );
};
