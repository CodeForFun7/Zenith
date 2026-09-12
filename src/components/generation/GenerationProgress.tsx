import React, { useState, useEffect } from 'react';
import { useGenerationStore } from '../../stores/generation.store';
import { useModelStore } from '../../stores/model.store';
import { useImageStore } from '../../stores/image.store';
import { useSystemStore } from '../../stores/system.store';
import { formatSeconds } from '../../utils/format.utils';
import { Clock, X, Loader2, Sparkles, Cpu, Image as ImageIcon } from 'lucide-react';

export const GenerationProgress: React.FC = () => {
  const { status, currentStageLabel, progress, cancelGeneration } = useGenerationStore();
  const { models, selectedModelId } = useModelStore();
  const { images, selectedImageId } = useImageStore();
  const { stats } = useSystemStore();
  const [elapsed, setElapsed] = useState(0);

  const isProcessing =
    status !== 'idle' && status !== 'completed' && status !== 'failed';

  useEffect(() => {
    let timer: any;
    if (isProcessing) {
      setElapsed(0);
      timer = setInterval(() => {
        setElapsed((e) => e + 1);
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [isProcessing]);

  if (!isProcessing) return null;

  const model = models.find((m) => m.id === selectedModelId);
  const activeImage = images.find((i) => i.id === selectedImageId) || images[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 select-none">
      <div className="w-full max-w-lg bg-zinc-900 border border-zinc-700/80 rounded-xl shadow-2xl p-6 text-xs text-zinc-300 space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-zinc-800 border border-zinc-700 flex items-center justify-center text-white">
              <Loader2 size={18} className="animate-spin" />
            </div>
            <div>
              <h3 className="font-semibold text-zinc-100 text-sm tracking-tight flex items-center gap-2">
                Processing Model Inference
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400 border border-zinc-700">
                  {model?.selectedVariant?.toUpperCase() || 'VIT-G'}
                </span>
              </h3>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                Depth Anything V2 is calculating depth and generating 3D terrain...
              </p>
            </div>
          </div>
          <button
            onClick={cancelGeneration}
            className="p-1.5 text-zinc-500 hover:text-white rounded-md hover:bg-zinc-800 border border-transparent hover:border-zinc-700 transition-colors"
            title="Cancel inference"
          >
            <X size={16} />
          </button>
        </div>

        {/* Dynamic Progress Bar */}
        <div className="space-y-2 p-3.5 rounded-lg bg-zinc-950 border border-zinc-800">
          <div className="flex justify-between items-center text-[12px]">
            <span className="font-medium text-white flex items-center gap-2">
              <Sparkles size={13} className="text-zinc-400 animate-pulse" />
              {currentStageLabel || 'Running monocular depth estimation...'}
            </span>
            <span className="font-mono text-white font-semibold tabular-nums text-sm">
              {progress}%
            </span>
          </div>
          <div className="h-2 w-full bg-zinc-800 rounded-full overflow-hidden p-0.5 border border-zinc-700/50">
            <div
              className="h-full bg-white rounded-full transition-all duration-300 shadow-[0_0_10px_rgba(255,255,255,0.5)]"
              style={{ width: `${Math.max(4, progress)}%` }}
            />
          </div>
        </div>

        {/* Telemetry Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono text-[11px]">
          <div className="p-2.5 rounded bg-zinc-950 border border-zinc-800/80 flex flex-col">
            <span className="text-[9px] text-zinc-500 uppercase tracking-wider mb-1 flex items-center gap-1">
              <Cpu size={10} /> Model
            </span>
            <span className="text-zinc-200 truncate font-semibold">
              {model?.displayName || 'Depth Anything V2'}
            </span>
          </div>

          <div className="p-2.5 rounded bg-zinc-950 border border-zinc-800/80 flex flex-col">
            <span className="text-[9px] text-zinc-500 uppercase tracking-wider mb-1 flex items-center gap-1">
              <ImageIcon size={10} /> Target Image
            </span>
            <span className="text-zinc-200 truncate" title={activeImage?.name}>
              {activeImage?.name || 'Imported Imagery'}
            </span>
          </div>

          <div className="p-2.5 rounded bg-zinc-950 border border-zinc-800/80 flex flex-col">
            <span className="text-[9px] text-zinc-500 uppercase tracking-wider mb-1 flex items-center gap-1">
              <Clock size={10} /> Elapsed
            </span>
            <span className="text-zinc-200 tabular-nums">
              {formatSeconds(elapsed)}
            </span>
          </div>

          <div className="p-2.5 rounded bg-zinc-950 border border-zinc-800/80 flex flex-col">
            <span className="text-[9px] text-zinc-500 uppercase tracking-wider mb-1">
              Engine
            </span>
            <span className="text-zinc-200 truncate">
              {stats.backend === 'CUDA' ? 'GPU (CUDA)' : stats.backend}
            </span>
          </div>
        </div>

        {/* Footer info & Cancel */}
        <div className="flex items-center justify-between pt-1 text-[11px] text-zinc-500">
          <span>Producing depth.png, terrain.ply, and terrain.glb</span>
          <button
            onClick={cancelGeneration}
            className="text-[11px] font-mono text-zinc-400 hover:text-rose-400 underline decoration-zinc-700 hover:decoration-rose-400 transition-colors"
          >
            Cancel generation
          </button>
        </div>
      </div>
    </div>
  );
};
