import React from 'react';
import { ReconstructionModel } from '../../types/model';
import { Download } from 'lucide-react';

interface ExtendedModelLike extends ReconstructionModel {
  isAvailable?: boolean;
  installProgress?: {
    step?: string;
    message?: string;
    percent?: number;
    downloadedStr?: string;
  };
}

interface ModelCardProps {
  model: ExtendedModelLike;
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
  const isAvailable = model.isAvailable !== false && !model.displayName.includes('Coming Soon');

  return (
    <div
      onClick={() => {
        if (isAvailable) {
          onSelect();
        }
      }}
      className={`rounded px-2.5 py-2 transition-all duration-150 border select-none ${
        !isAvailable
          ? 'opacity-50 cursor-not-allowed bg-transparent border-transparent text-zinc-600'
          : isSelected
          ? 'bg-zinc-800 border-zinc-600 text-white cursor-pointer'
          : 'bg-transparent border-transparent hover:bg-zinc-900 text-zinc-400 hover:text-zinc-200 cursor-pointer'
      }`}
    >
      {/* Header row: Status dot, Model Name, Action */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              !isAvailable
                ? 'bg-zinc-800'
                : model.isInstalled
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
          {!isAvailable ? (
            <span className="text-[9px] font-mono px-1 py-0.5 rounded bg-zinc-900 text-zinc-600 border border-zinc-800">
              Coming soon
            </span>
          ) : !model.isDownloading && !model.isInstalled ? (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onDownload();
              }}
              className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white flex items-center gap-1 border border-zinc-700 transition-colors"
              title="Download Depth Anything V2"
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
            <span className="truncate" title={model.downloadedStr || model.installProgress?.message || 'Downloading…'}>
              {model.downloadedStr || model.installProgress?.message || 'Downloading…'}
            </span>
            <span className="text-zinc-200 font-semibold shrink-0 ml-1">{model.downloadProgress || 0}%</span>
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
