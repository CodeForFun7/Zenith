import React from 'react';
import { useUiStore } from '../../stores/ui.store';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';

export const ShortcutsModal: React.FC = () => {
  const { isShortcutsModalOpen, setShortcutsModalOpen } = useUiStore();

  const shortcuts = [
    { key: 'Space / Enter', desc: 'Trigger 3D Terrain Generation' },
    { key: 'R', desc: 'Reset 3D Viewport Camera' },
    { key: 'G', desc: 'Toggle Ground Elevation Grid' },
    { key: 'W', desc: 'Toggle Triangle Wireframe Overlay' },
    { key: 'L', desc: 'Toggle Sun Directional Lighting' },
    { key: 'P', desc: 'Toggle Perspective / Orthographic Camera' },
    { key: 'F', desc: 'Toggle Viewport Fullscreen' },
    { key: 'Left Click + Drag', desc: 'Orbit 3D Camera' },
    { key: 'Right Click + Drag', desc: 'Pan Viewport' },
    { key: 'Scroll Wheel', desc: 'Zoom In / Out' },
    { key: 'Ctrl + O', desc: 'Import Satellite Images' },
    { key: 'Ctrl + E', desc: 'Open Export Dialog' },
  ];

  return (
    <Modal
      isOpen={isShortcutsModalOpen}
      onClose={() => setShortcutsModalOpen(false)}
      title="Keyboard & Viewport Shortcuts"
      subtitle="Desktop navigation controls for high-speed geospatial reconstruction"
      maxWidth="max-w-md"
    >
      <div className="space-y-2">
        {shortcuts.map((s, idx) => (
          <div
            key={idx}
            className="flex items-center justify-between py-1.5 px-2.5 rounded bg-[#151822] border border-[#222736] font-mono text-xs"
          >
            <span className="text-zinc-400">{s.desc}</span>
            <kbd className="px-2 py-0.5 rounded bg-[#1f2536] border border-[#313a52] text-sky-300 text-[11px] font-semibold">
              {s.key}
            </kbd>
          </div>
        ))}
        <div className="flex justify-end pt-3">
          <Button size="sm" onClick={() => setShortcutsModalOpen(false)}>
            Close
          </Button>
        </div>
      </div>
    </Modal>
  );
};
