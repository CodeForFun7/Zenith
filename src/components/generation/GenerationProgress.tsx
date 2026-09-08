import React, { useState, useEffect } from 'react';
import { useGenerationStore } from '../../stores/generation.store';
import { useModelStore } from '../../stores/model.store';
import { useImageStore } from '../../stores/image.store';
import { useSystemStore } from '../../stores/system.store';
import { formatSeconds } from '../../utils/format.utils';
import { Clock, X } from 'lucide-react';

export const GenerationProgress: React.FC = () => {
  const { status, currentStageLabel, progress, cancelGeneration } = useGenerationStore();
  const { models, selectedModelId } = useModelStore();
  const { images } = useImageStore();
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

  return (
    <div className="absolute inset-0 z-30 bg-black/80 backdrop-blur-sm flex items-center justify-center p-6 select-none">
      <div className="w-full max-w-md bg-zinc-900 border border-zinc-700 rounded-lg shadow-2xl p-5 text-xs text-zinc-300 space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-zinc-300 animate-pulse" />
            <h4 className="font-semibold text-zinc-100 text-sm">Generating 3D Model…</h4>
          </div>
          <button
            onClick={cancelGeneration}
            className="p-1 text-zinc-600 hover:text-white rounded hover:bg-zinc-800 transition-colors"
            title="Cancel"
          >
            <X size={14} />
          </button>
        </div>

        {/* Progress */}
        <div className="space-y-1.5">
          <div className="flex justify-between items-center">
            <span className="text-zinc-300">{currentStageLabel}</span>
            <span className="font-mono text-zinc-200 tabular-nums">{progress}%</span>
          </div>
          <div className="h-1 w-full bg-zinc-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-zinc-400 transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        {/* Telemetry */}
        <div className="grid grid-cols-2 gap-2 p-2.5 rounded bg-zinc-950 border border-zinc-800 font-mono text-[11px]">
          <div className="flex flex-col">
            <span className="text-[10px] text-zinc-600 uppercase tracking-wider">Model</span>
            <span className="text-zinc-300 truncate">{model?.displayName || '—'}</span>
          </div>
          <div className="flex flex-col">
            <span className="text-[10px] text-zinc-600 uppercase tracking-wider">Images</span>
            <span className="text-zinc-300">{images.length}</span>
          </div>
          <div className="flex flex-col">
            <span className="text-[10px] text-zinc-600 uppercase tracking-wider">Elapsed</span>
            <span className="text-zinc-300 flex items-center gap-1">
              <Clock size={10} /> {formatSeconds(elapsed)}
            </span>
          </div>
          <div className="flex flex-col">
            <span className="text-[10px] text-zinc-600 uppercase tracking-wider">GPU</span>
            <span className="text-zinc-300">
              {stats.gpuUsagePercent}% ({stats.backend})
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
