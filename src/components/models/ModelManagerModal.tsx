import React from 'react';
import { useModelStore } from '../../stores/model.store';
import { useUiStore } from '../../stores/ui.store';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Download, Trash2, CheckCircle2, HardDrive } from 'lucide-react';

export const ModelManagerModal: React.FC = () => {
  const { models, downloadModel, deleteModel } = useModelStore();
  const { isModelManagerModalOpen, setModelManagerModalOpen, addToast } = useUiStore();

  const totalInstalledSize = models
    .filter((m) => m.isInstalled)
    .reduce((acc, m) => acc + m.sizeBytes, 0);

  return (
    <Modal
      isOpen={isModelManagerModalOpen}
      onClose={() => setModelManagerModalOpen(false)}
      title="Model Manager"
      subtitle="Download and manage AI depth estimation weights"
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4">
        {/* Storage Summary */}
        <div className="flex items-center justify-between p-3 rounded bg-zinc-900 border border-zinc-800">
          <div className="flex items-center gap-2 text-zinc-400">
            <HardDrive size={14} className="text-zinc-500" />
            <span>Installed weights</span>
          </div>
          <div className="font-mono text-xs text-zinc-300">
            {(totalInstalledSize / (1024 * 1024 * 1024)).toFixed(2)} GB
          </div>
        </div>

        {/* Model Catalog */}
        <div className="space-y-2">
          {models.map((model) => (
            <div
              key={model.id}
              className="p-3 rounded bg-zinc-900 border border-zinc-800 flex items-center justify-between gap-4"
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      model.isInstalled ? 'bg-zinc-300' : 'bg-zinc-700'
                    }`}
                  />
                  <span className="font-semibold text-zinc-200 text-xs">{model.displayName}</span>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-500 border border-zinc-700">
                    {model.sizeDisplay}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-500 mt-1.5 line-clamp-2">{model.description}</p>
                <div className="flex items-center gap-3 mt-1.5 text-[10px] text-zinc-600 font-mono">
                  <span>{model.recommendedHardware}</span>
                  {model.supportsNormals && <span className="text-zinc-400">✓ Surface Normals</span>}
                </div>
              </div>

              {/* Action */}
              <div className="shrink-0 flex items-center gap-2">
                {model.isInstalled ? (
                  <>
                    <span className="text-[11px] text-zinc-400 flex items-center gap-1 font-mono">
                      <CheckCircle2 size={12} /> Ready
                    </span>
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={() => {
                        deleteModel(model.id);
                        addToast(`Removed ${model.displayName}`, 'info');
                      }}
                      title="Uninstall model weights"
                      className="text-zinc-600 hover:text-rose-400"
                    >
                      <Trash2 size={12} />
                    </Button>
                  </>
                ) : model.isDownloading ? (
                  <div className="flex items-center gap-2 text-zinc-400 font-mono text-xs">
                    <span className="w-3 h-3 border border-zinc-500 border-t-transparent rounded-full animate-spin" />
                    <span>{model.downloadProgress}%</span>
                  </div>
                ) : (
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<Download size={12} />}
                    onClick={async () => {
                      addToast(`Downloading ${model.displayName}…`, 'info');
                      await downloadModel(model.id);
                      addToast(`${model.displayName} ready`, 'success');
                    }}
                  >
                    Download
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="flex justify-end pt-2">
          <Button size="sm" onClick={() => setModelManagerModalOpen(false)}>
            Done
          </Button>
        </div>
      </div>
    </Modal>
  );
};
