import React from 'react';
import { useGenerationStore } from '../../stores/generation.store';
import { useImageStore } from '../../stores/image.store';
import { useModelStore } from '../../stores/model.store';
import { useUiStore } from '../../stores/ui.store';
import { Play, Loader2, Check } from 'lucide-react';

export const GenerateButton: React.FC = () => {
  const { status, progress, startGeneration, cancelGeneration, result } = useGenerationStore();
  const { images, selectedImageId } = useImageStore();
  const { selectedModelId, models } = useModelStore();
  const { addToast } = useUiStore();

  const activeImage = images.find((i) => i.id === selectedImageId) || images[0];

  const hasGeneratedPointCloud = Boolean(
    activeImage && (
      activeImage.glbPath ||
      activeImage.plyPath ||
      activeImage.status === 'processed' ||
      (result && result.imageId === activeImage.id && status === 'completed')
    )
  );

  const isProcessing =
    status !== 'idle' && status !== 'completed' && status !== 'failed';

  const handleClick = async () => {
    if (isProcessing) {
      cancelGeneration();
      addToast('Generation cancelled', 'info');
      return;
    }

    if (images.length === 0) {
      addToast('Please import satellite imagery first', 'warning');
      return;
    }

    const model = models.find((m) => m.id === selectedModelId);
    if (!model) {
      addToast('Please select a reconstruction model', 'warning');
      return;
    }

    if (!model.isInstalled) {
      addToast(`Please download "${model.displayName}" first`, 'warning');
      return;
    }

    addToast(`Starting 3D reconstruction with ${model.displayName}...`, 'info');
    await startGeneration();
  };

  if (isProcessing) {
    return (
      <button
        onClick={handleClick}
        className="h-7 px-3 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-300 font-medium text-xs flex items-center gap-2 transition-all select-none"
        title="Click to cancel generation"
      >
        <Loader2 size={12} className="animate-spin text-zinc-400" />
        <span className="font-mono text-[11px] tabular-nums">{progress}%</span>
        <span className="text-[11px] text-zinc-500">Processing…</span>
      </button>
    );
  }

  if (hasGeneratedPointCloud) {
    return (
      <button
        onClick={handleClick}
        className="h-7 px-3 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-300 font-medium text-xs flex items-center gap-1.5 transition-all select-none"
      >
        <Check size={12} className="text-zinc-300" />
        <span>Generated</span>
        <span className="text-[10px] text-zinc-500 ml-1">Re-run</span>
      </button>
    );
  }

  return (
    <button
      onClick={handleClick}
      className="h-7 px-3.5 rounded bg-zinc-100 hover:bg-white text-zinc-950 font-semibold text-xs flex items-center gap-1.5 transition-all shadow-sm hover:shadow active:scale-[0.98] select-none cursor-pointer"
    >
      <Play size={11} className="fill-current text-zinc-900" />
      <span>Generate</span>
    </button>
  );
};
