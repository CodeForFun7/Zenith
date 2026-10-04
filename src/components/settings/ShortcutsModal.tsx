import React from 'react';
import { useUiStore } from '../../stores/ui.store';
import { Modal } from '../ui/Modal';
import { Orbit, Compass, Footprints, Eye, Sparkles } from 'lucide-react';

interface ShortcutItem {
  key: string;
  desc: string;
}

interface ShortcutCategory {
  title: string;
  icon: React.ReactNode;
  description: string;
  items: ShortcutItem[];
}

export const ShortcutsModal: React.FC = () => {
  const { isShortcutsModalOpen, setShortcutsModalOpen } = useUiStore();

  const categories: ShortcutCategory[] = [
    {
      title: 'Orbit Navigation',
      icon: <Orbit size={15} className="text-zinc-400" />,
      description: 'Standard 3D inspection and rotational camera controls',
      items: [
        { key: 'Left Click + Drag', desc: 'Orbit / Rotate camera around model' },
        { key: 'Right Click + Drag', desc: 'Pan viewport horizontally and vertically' },
        { key: 'Scroll Wheel', desc: 'Zoom in and out' },
        { key: 'Double Click', desc: 'Fly to & focus orbit target on clicked surface point' },
        { key: 'R', desc: 'Reset 3D camera to default overview' },
      ],
    },
    {
      title: 'Fly Navigation',
      icon: <Compass size={15} className="text-zinc-400" />,
      description: 'First-person 6-DOF flythrough locomotion',
      items: [
        { key: 'W / A / S / D', desc: 'Fly forward / strafe left / backward / right' },
        { key: 'E / Space', desc: 'Ascend vertically (fly upwards)' },
        { key: 'Q', desc: 'Descend vertically (fly downwards)' },
        { key: 'Left Click + Drag', desc: 'Look around 360° (pitch & yaw)' },
        { key: 'Double Click', desc: 'Smoothly fly camera to clicked surface point' },
        { key: 'Scroll Wheel', desc: 'Adjust flight speed (0.2x – 4.0x)' },
        { key: 'R', desc: 'Reset camera back to default overview' },
      ],
    },
    {
      title: 'Street View Navigation',
      icon: <Footprints size={15} className="text-zinc-400" />,
      description: 'Pedestrian ground-clamped walk and teleportation',
      items: [
        { key: 'W / A / S / D', desc: 'Walk forward / strafe left / backward / right' },
        { key: 'Left Click + Drag', desc: 'Look around 360° horizontally & vertically' },
        { key: 'Double Click', desc: 'Teleport directly to clicked surface point on terrain' },
        { key: 'Scroll Wheel', desc: 'Adjust walking speed (0.2x – 4.0x)' },
        { key: 'R', desc: 'Reset camera back to default overview' },
      ],
    },
    {
      title: 'Viewport & Visuals',
      icon: <Eye size={15} className="text-zinc-400" />,
      description: 'Display layers, lighting, and overlay toggles',
      items: [
        { key: 'M', desc: 'Toggle triangle wireframe overlay (3D Terrain)' },
        { key: 'G', desc: 'Toggle ground elevation grid' },
        { key: 'L', desc: 'Toggle sun directional lighting' },
        { key: 'F', desc: 'Toggle viewport fullscreen' },
      ],
    },
    {
      title: 'Workspace & Generation',
      icon: <Sparkles size={15} className="text-zinc-400" />,
      description: 'Core actions, input processing, and export shortcuts',
      items: [
        { key: 'Space / Enter', desc: 'Trigger 3D terrain generation (Orbit mode)' },
        { key: 'Ctrl + E', desc: 'Open 3D model export dialog' },
        { key: 'Ctrl + O', desc: 'Import satellite or aerial image' },
        { key: '? / Ctrl + /', desc: 'Open keyboard shortcuts dialog' },
      ],
    },
  ];

  return (
    <Modal
      isOpen={isShortcutsModalOpen}
      onClose={() => setShortcutsModalOpen(false)}
      title="Keyboard & Viewport Shortcuts"
      subtitle="Categorized desktop navigation and viewport shortcuts"
      maxWidth="max-w-xl"
    >
      <div className="space-y-3">
        {categories.map((category) => (
          <div key={category.title} className="rounded-lg bg-zinc-800 border border-zinc-700/70 p-3 shadow-sm">
            <div className="flex items-center gap-2.5 mb-2.5 pb-2 border-b border-zinc-700/60">
              <div className="w-7 h-7 rounded-lg bg-zinc-900 border border-zinc-700/80 flex items-center justify-center shrink-0">
                {category.icon}
              </div>
              <div>
                <h4 className="text-xs font-semibold text-zinc-100 tracking-tight">
                  {category.title}
                </h4>
                <p className="text-[10px] text-zinc-400">{category.description}</p>
              </div>
            </div>

            <div className="space-y-1.5">
              {category.items.map((item, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between py-1.5 px-2.5 rounded-md bg-zinc-900/70 hover:bg-zinc-900 border border-zinc-700/50 text-xs transition-colors"
                >
                  <span className="text-zinc-300 text-[11px]">{item.desc}</span>
                  <kbd className="px-2 py-0.5 rounded bg-zinc-800 border border-zinc-700/80 text-sky-400 text-[11px] font-mono font-medium shadow-sm shrink-0 ml-2">
                    {item.key}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
};
