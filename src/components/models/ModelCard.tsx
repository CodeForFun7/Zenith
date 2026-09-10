import React from 'react';
import { ReconstructionModel } from '../../types/model';
import { Download } from 'lucide-react';

interface ModelCardProps {
  model: ReconstructionModel;
  isSelected: boolean;
  onSelect: () => void;
  onDownload: () => void;
}

export const ModelCard: React.FC<ModelCardProps> = ({
  model,
  isSelected,
  onSelect,
  onDownload,
}) => {
  return (
    <div
      onClick={onSelect}
      className={`rounded px-2.5 py-2 cursor-pointer transition-all duration-150 border select-none ${
        isSelected
          ? 'bg-zinc-800 border-zinc-600 text-white'
          : 'bg-transparent border-transparent hover:bg-zinc-900 text-zinc-400 hover:text-zinc-200'
      }`}
    >
      {/* Header row: Status dot, Model Name, Action */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              model.isInstalled
                ? isSelected
                  ? 'bg-white'
                  : 'bg-zinc-300'
                : 'bg-zinc-700'
            }`}
          />
          <span className="font-medium text-xs truncate tracking-tight">{model.displayName}</span>
        </div>

        {/* Right action */}
        <div className="shrink-0">
          {!model.isDownloading && !model.isInstalled ? (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onDownload();
              }}
              className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white flex items-center gap-1 border border-zinc-700 transition-colors"
              title="Download model weights"
            >
              <Download size={10} /> Get
            </button>
          ) : null}
        </div>
      </div>

      {/* Download Progress Bar */}
      {model.isDownloading && (
        <div className="mt-2 space-y-1">
          <div className="flex items-center justify-between text-[9px] font-mono text-zinc-400">
            <span className="truncate">{model.downloadedStr || 'Downloading…'}</span>
            <span className="text-zinc-200 font-semibold">{model.downloadProgress || 0}%</span>
          </div>
          <div className="w-full bg-zinc-800 rounded-full h-1 overflow-hidden">
            <div
              className="bg-white h-full transition-all duration-300 rounded-full shadow-[0_0_6px_rgba(255,255,255,0.4)]"
              style={{ width: `${Math.max(2, model.downloadProgress || 0)}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
};


