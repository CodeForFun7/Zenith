import React, { useRef } from 'react';
import { useUiStore } from '../../stores/ui.store';
import { useImageStore } from '../../stores/image.store';
import { Button } from '../ui/Button';
import { ListFilter, Plus, Trash2, Play, ChevronDown, ChevronUp } from 'lucide-react';
import { processImportedFile } from '../../services/image.service';
import { validateImageFile } from '../../utils/validation.utils';

export const BatchQueueBar: React.FC = () => {
  const {
    isBatchQueueOpen,
    toggleBatchQueue,
    batchJobs,
    addBatchJobs,
    clearCompletedBatchJobs,
    runBatchQueue,
  } = useUiStore();

  const { addImage } = useImageStore();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const pendingCount = batchJobs.filter((j) => j.status === 'pending').length;
  const isRunning = batchJobs.some((j) => j.status === 'processing');

  const handleBatchFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const added: Array<{ id: string; name: string }> = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const val = validateImageFile(file);
      if (!val.valid) continue;

      try {
        const satImage = await processImportedFile(file);
        addImage(satImage);
        added.push({ id: satImage.id, name: satImage.name });
      } catch (err) {
        // skip
      }
    }

    if (added.length > 0) {
      addBatchJobs(added);
    }
  };

  return (
    <div className="bg-[#0b0d13] border-t border-[#1c202c] select-none shrink-0 text-xs text-zinc-300">
      <input
        type="file"
        ref={fileInputRef}
        onChange={(e) => handleBatchFiles(e.target.files)}
        multiple
        accept=".png,.jpg,.jpeg,.tif,.tiff,.webp"
        className="hidden"
      />

      {/* Main Bar */}
      <div className="h-10 px-4 flex items-center justify-between">
        {/* Left: Title & Toggle */}
        <div className="flex items-center gap-2 cursor-pointer" onClick={toggleBatchQueue}>
          <button className="text-zinc-400 hover:text-white">
            {isBatchQueueOpen ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
          </button>
          <span className="font-semibold text-zinc-200 font-mono text-xs flex items-center gap-1.5">
            <ListFilter size={13} className="text-sky-400" />
            Batch Queue
          </span>
          <span className="text-[11px] text-zinc-500 font-mono">
            ({batchJobs.length} {batchJobs.length === 1 ? 'Job' : 'Jobs'})
          </span>
        </div>

        {/* Center: Message if empty */}
        <div className="text-[11px] text-zinc-500 font-mono hidden md:block">
          {batchJobs.length === 0
            ? 'No batch jobs — add multiple aerial tiles to reconstruct sequentially.'
            : `${pendingCount} pending, ${batchJobs.length - pendingCount} finished`}
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-2">
          <Button
            size="xs"
            variant="secondary"
            icon={<Plus size={12} />}
            onClick={() => fileInputRef.current?.click()}
          >
            Add Images
          </Button>

          <Button
            size="xs"
            variant="secondary"
            icon={<Trash2 size={12} />}
            onClick={clearCompletedBatchJobs}
            disabled={batchJobs.every((j) => j.status !== 'completed')}
          >
            Clear Completed
          </Button>

          <Button
            size="xs"
            variant="primary"
            icon={<Play size={10} className="fill-current" />}
            onClick={runBatchQueue}
            isLoading={isRunning}
            disabled={pendingCount === 0}
          >
            Run Queue
          </Button>
        </div>
      </div>

      {/* Expanded Drawer Area */}
      {isBatchQueueOpen && (
        <div className="max-h-40 overflow-y-auto px-4 py-2 border-t border-[#181c26] bg-[#08090e] space-y-1.5">
          {batchJobs.length === 0 ? (
            <p className="text-[11px] text-zinc-500 py-3 text-center font-mono">
              The batch queue is currently empty. Drop or select images to queue automated 3D processing.
            </p>
          ) : (
            batchJobs.map((job) => (
              <div
                key={job.id}
                className="flex items-center justify-between px-3 py-1.5 rounded bg-[#10131b] border border-[#1d2230] text-[11px] font-mono"
              >
                <div className="flex items-center gap-2 truncate">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      job.status === 'completed'
                        ? 'bg-emerald-400'
                        : job.status === 'processing'
                        ? 'bg-sky-400 animate-pulse'
                        : 'bg-zinc-600'
                    }`}
                  />
                  <span className="truncate text-zinc-300">{job.imageName}</span>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  {job.status === 'processing' && (
                    <div className="w-24 bg-zinc-800 rounded-full h-1 overflow-hidden">
                      <div className="bg-sky-400 h-full" style={{ width: `${job.progress}%` }} />
                    </div>
                  )}
                  <span className="text-[10px] text-zinc-400 uppercase">{job.status}</span>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
