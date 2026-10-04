import React from 'react';
import { useUiStore } from '../../stores/ui.store';
import { Modal } from '../ui/Modal';
import { Orbit, Compass, Footprints, Info, Globe } from 'lucide-react';

interface NavigationModeGuide {
  id: string;
  name: string;
  badge: string;
  icon: React.ReactNode;
  summary: string;
  explanation: string;
  controls: { action: string; key: string }[];
  proTip: string;
}

export const NavigationGuideModal: React.FC = () => {
  const { isNavigationGuideOpen, setNavigationGuideOpen } = useUiStore();

  const modes: NavigationModeGuide[] = [
    {
      id: 'orbit',
      name: 'Orbit Mode',
      badge: 'INSPECT & ROTATE',
      icon: <Orbit size={15} className="text-zinc-400" />,
      summary: 'Inspect and rotate around 3D models and terrain',
      explanation:
        'Standard CAD-style camera that revolves smoothly around the model. Best for overall inspection, examining elevation contours, and viewing the model from any orbital angle. (Default and exclusive mode for Point Cloud).',
      controls: [
        { action: 'Orbit / Rotate around target center', key: 'Left Click + Drag' },
        { action: 'Pan viewport horizontally & vertically', key: 'Right Click + Drag' },
        { action: 'Zoom camera in and out', key: 'Scroll Wheel' },
        { action: 'Focus & fly target to clicked surface point', key: 'Double Click' },
        { action: 'Reset camera position & target to default overview', key: 'R Key' },
      ],
      proTip: 'Double-clicking on any detail re-centers the orbit pivot directly on that spot for close-up examination.',
    },
    {
      id: 'fly',
      name: 'Flythrough Mode',
      badge: '6-DOF FREE FLIGHT',
      icon: <Compass size={15} className="text-zinc-400" />,
      summary: 'First-person aerial flight locomotion with 6 degrees of freedom',
      explanation:
        'Fly freely through 3D space like a drone or aircraft. Allows soaring over mountain peaks, diving into canyons, and traversing large terrain reconstructions at any elevation without height constraints.',
      controls: [
        { action: 'Fly forward / backward along gaze direction', key: 'W / S' },
        { action: 'Strafe left / right horizontally', key: 'A / D' },
        { action: 'Ascend vertically (fly upwards)', key: 'E / Space' },
        { action: 'Descend vertically (fly downwards)', key: 'Q' },
        { action: 'Look around 360° (pitch & yaw)', key: 'Left Click + Drag' },
        { action: 'Fly-to: smoothly fly camera to clicked surface point', key: 'Double Click' },
        { action: 'Adjust flight speed dynamically (0.2x – 4.0x)', key: 'Scroll Wheel / Slider' },
        { action: 'Reset camera back to default overview position', key: 'R Key' },
      ],
      proTip: 'Use the plus crosshair (+) to orient your flight heading. The mouse scroll wheel provides instant throttle adjustment.',
    },
    {
      id: 'street',
      name: 'Street View Mode',
      badge: 'GROUND-CLAMPED WALK',
      icon: <Footprints size={15} className="text-zinc-400" />,
      summary: 'Pedestrian ground-level walking and instant surface teleportation',
      explanation:
        'Walk across the terrain surface at realistic pedestrian eye height (2.2m). Features automatic per-frame terrain elevation clamping that continuously and smoothly adjusts height as you walk over hills and slopes.',
      controls: [
        { action: 'Walk forward / backward along ground level', key: 'W / S' },
        { action: 'Strafe left / right on terrain surface', key: 'A / D' },
        { action: 'Look around 360° horizontally & vertically', key: 'Left Click + Drag' },
        { action: 'Teleport directly to any clicked surface point', key: 'Double Click' },
        { action: 'Adjust walking pace (0.2x – 4.0x)', key: 'Scroll Wheel / Slider' },
        { action: 'Reset camera back to default overview position', key: 'R Key' },
      ],
      proTip: 'Double-clicking any spot on the terrain instantly teleports you right there at ground eye level.',
    },
  ];

  return (
    <Modal
      isOpen={isNavigationGuideOpen}
      onClose={() => setNavigationGuideOpen(false)}
      title="3D Navigation Modes Guide"
      subtitle="Complete guide to Orbit, Flythrough, and Street View camera navigation"
      maxWidth="max-w-xl"
    >
      <div className="space-y-3.5">
        {/* Universal Controls Highlight */}
        <div className="rounded-lg bg-zinc-800 border border-zinc-700/70 p-3 shadow-sm">
          <div className="flex items-center gap-2.5 mb-2.5 pb-2 border-b border-zinc-700/60">
            <div className="w-7 h-7 rounded-lg bg-zinc-900 border border-zinc-700/80 flex items-center justify-center shrink-0">
              <Globe size={15} className="text-zinc-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-xs font-semibold text-zinc-100 tracking-tight">
                  Universal Controls
                </h4>
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-zinc-900 text-zinc-400 border border-zinc-700/80 font-mono">
                  ALL MODES
                </span>
              </div>
              <p className="text-[10px] text-zinc-400">These essential actions function identically in Orbit, Fly, and Street View modes</p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
            <div className="flex items-center justify-between py-1 px-2.5 rounded-md bg-zinc-900/70 border border-zinc-700/50">
              <span className="text-zinc-300">Reset camera to overview</span>
              <kbd className="px-1.5 py-0.5 rounded bg-zinc-800 border border-zinc-700/80 text-sky-400 font-mono text-[10px] font-medium">R Key</kbd>
            </div>
            <div className="flex items-center justify-between py-1 px-2.5 rounded-md bg-zinc-900/70 border border-zinc-700/50">
              <span className="text-zinc-300">Fly-to / Teleport to point</span>
              <kbd className="px-1.5 py-0.5 rounded bg-zinc-800 border border-zinc-700/80 text-sky-400 font-mono text-[10px] font-medium">Double Click</kbd>
            </div>
            <div className="flex items-center justify-between py-1 px-2.5 rounded-md bg-zinc-900/70 border border-zinc-700/50">
              <span className="text-zinc-300">Toggle Fullscreen Viewport</span>
              <kbd className="px-1.5 py-0.5 rounded bg-zinc-800 border border-zinc-700/80 text-sky-400 font-mono text-[10px] font-medium">F Key</kbd>
            </div>
            <div className="flex items-center justify-between py-1 px-2.5 rounded-md bg-zinc-900/70 border border-zinc-700/50">
              <span className="text-zinc-300">Toggle Elevation Ground Grid</span>
              <kbd className="px-1.5 py-0.5 rounded bg-zinc-800 border border-zinc-700/80 text-sky-400 font-mono text-[10px] font-medium">G Key</kbd>
            </div>
          </div>
        </div>

        {modes.map((mode) => (
          <div key={mode.id} className="rounded-lg bg-zinc-800 border border-zinc-700/70 p-3.5 shadow-sm">
            {/* Header */}
            <div className="flex items-center justify-between pb-2 mb-2.5 border-b border-zinc-700/60">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-zinc-900 border border-zinc-700/80 flex items-center justify-center shrink-0">
                  {mode.icon}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs font-semibold text-zinc-100 tracking-tight">
                      {mode.name}
                    </h4>
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-zinc-900 text-zinc-400 border border-zinc-700/80 font-mono">
                      {mode.badge}
                    </span>
                  </div>
                  <p className="text-[10px] text-zinc-400">{mode.summary}</p>
                </div>
              </div>
            </div>

            {/* Explanation paragraph */}
            <p className="text-[11px] text-zinc-300 leading-relaxed mb-2.5">
              {mode.explanation}
            </p>

            {/* Controls */}
            <div className="space-y-1 mb-2.5">
              {mode.controls.map((ctrl, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between py-1 px-2.5 rounded-md bg-zinc-900/70 border border-zinc-700/50 text-xs"
                >
                  <span className="text-zinc-300 text-[11px]">{ctrl.action}</span>
                  <kbd className="px-2 py-0.5 rounded bg-zinc-800 border border-zinc-700/80 text-sky-400 text-[11px] font-mono font-medium shadow-sm shrink-0 ml-2">
                    {ctrl.key}
                  </kbd>
                </div>
              ))}
            </div>

            {/* Pro Tip Callout */}
            <div className="px-2.5 py-1.5 rounded bg-zinc-900/50 border border-zinc-700/40 text-[11px] text-zinc-400 flex items-center gap-1.5">
              <Info size={12} className="text-zinc-500 shrink-0" />
              <span>{mode.proTip}</span>
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
};
