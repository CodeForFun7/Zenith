import React, { useEffect } from 'react';
import { useModelStore, InstallStep } from '../../stores/model.store';
import { useUiStore } from '../../stores/ui.store';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Download, Trash2, CheckCircle2, HardDrive, AlertCircle, RefreshCw, Cpu, XCircle } from 'lucide-react';

const STEP_LABELS: Record<InstallStep, string> = {
  idle: '',
  checking_runtime: 'Checking Python 3.12…',
  installing_deps: 'Installing dependencies…',
  downloading: 'Downloading weights…',
  verifying: 'Verifying SHA-256…',
  done: 'Ready',
  error: 'Error',
};

const StatusBadge: React.FC<{ label: string; ok: boolean }> = ({ label, ok }) => (
  <span className={`inline-flex items-center gap-1 text-[9px] font-mono px-1.5 py-0.5 rounded border ${
    ok ? 'bg-zinc-900 border-zinc-700 text-zinc-400' : 'bg-zinc-950 border-zinc-800 text-zinc-700'
  }`}>
  <span className={`w-1 h-1 rounded-full ${ok ? 'bg-zinc-400' : 'bg-zinc-700'}`} />
    {label}
  </span>
);

export const ModelManagerModal: React.FC = () => {
  const { models, downloadModel, cancelInstall, deleteModel, refreshAllStatus, globalRuntimeInstalled } = useModelStore();
  const { isModelManagerModalOpen, setModelManagerModalOpen, addToast } = useUiStore();

  useEffect(() => {
    if (isModelManagerModalOpen) {
      refreshAllStatus();
    }
  }, [isModelManagerModalOpen, refreshAllStatus]);

  const totalInstalledSize = models
    .filter((m) => m.isInstalled)
    .reduce((acc, m) => acc + m.sizeBytes, 0);

  return (
    <Modal
      isOpen={isModelManagerModalOpen}
      onClose={() => setModelManagerModalOpen(false)}
      title="Model Manager"
      subtitle="Download and manage AI depth estimation models"
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4">
        {/* Runtime Status */}
        <div className={`flex items-center gap-3 p-3 rounded border ${
          globalRuntimeInstalled ? 'bg-zinc-900 border-zinc-800' : 'bg-amber-950/20 border-amber-900/40'
        }`}>
          <Cpu size={14} className={globalRuntimeInstalled ? 'text-zinc-400' : 'text-amber-600'} />
          <div className="flex-1">
            <div className="text-xs font-medium text-zinc-300">Bundled Python 3.12 Runtime</div>
            <div className="text-[10px] text-zinc-500 font-mono">
              {globalRuntimeInstalled ? 'Ready — managed by Zenith' : 'Verifying bundled runtime…'}
            </div>
          </div>
          {globalRuntimeInstalled && <CheckCircle2 size={14} className="text-zinc-400" />}
        </div>

        {/* Storage Summary */}
        <div className="flex items-center justify-between p-3 rounded bg-zinc-900 border border-zinc-800">
          <div className="flex items-center gap-2 text-zinc-400">
            <HardDrive size={14} className="text-zinc-500" />
            <span className="text-xs">Installed models</span>
          </div>
          <div className="font-mono text-xs text-zinc-300">
            {(totalInstalledSize / (1024 * 1024 * 1024)).toFixed(2)} GB
          </div>
        </div>

        {/* Model Catalog */}
        <div className="space-y-3">
          {models.map((model) => {
            const isAvailable = model.isAvailable !== false;
            const isActive = model.isDownloading;
            const step = model.installProgress.step;
            const hasError = step === 'error';

            return (
              <div key={model.id} className="p-3 rounded bg-zinc-900 border border-zinc-800 space-y-3">
                {/* Model header */}
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        !isAvailable
                          ? 'bg-zinc-800'
                          : model.isInstalled
                          ? 'bg-zinc-300'
                          : 'bg-zinc-700'
                      }`} />
                      <span className="font-semibold text-zinc-200 text-xs">{model.displayName}</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-500 border border-zinc-700">
                        {model.sizeDisplay}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-500 mt-1 line-clamp-2">{model.description}</p>
                    <div className="text-[10px] text-zinc-600 font-mono mt-1">{model.recommendedHardware}</div>

                    {/* Install status badges */}
                    {isAvailable && (
                      <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                        <StatusBadge label="Runtime" ok={model.runtimeInstalled} />
                        <StatusBadge label="Environment" ok={model.envInstalled} />
                        <StatusBadge label="Weights" ok={model.weightsInstalled} />
                      </div>
                    )}
                  </div>

                  {/* Action button */}
                  <div className="shrink-0 flex items-center gap-2">
                    {!isAvailable ? (
                      <span className="text-[10px] font-mono text-zinc-500 border border-zinc-800 px-2.5 py-1 rounded bg-zinc-950">
                        Coming soon
                      </span>
                    ) : model.isInstalled && !isActive ? (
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
                          className="text-zinc-600 hover:text-rose-400"
                          title="Uninstall model"
                        >
                          <Trash2 size={12} />
                        </Button>
                      </>
                    ) : isActive ? (
                      <div className="flex items-center gap-1.5">
                        <Button
                          size="xs"
                          variant="ghost"
                          onClick={() => {
                            cancelInstall(model.id);
                            addToast('Download cancelled', 'info');
                          }}
                          className="text-zinc-400 hover:text-rose-400"
                          title="Cancel download"
                        >
                          <XCircle size={14} />
                        </Button>
                        <span className="w-3 h-3 border border-zinc-500 border-t-transparent rounded-full animate-spin" />
                      </div>
                    ) : hasError ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={<RefreshCw size={12} />}
                        onClick={() => downloadModel(model.id)}
                        className="text-amber-500 hover:text-amber-400 border-amber-900"
                      >
                        Retry
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={<Download size={12} />}
                        onClick={() => {
                          addToast(`Downloading ${model.displayName}…`, 'info');
                          downloadModel(model.id);
                        }}
                      >
                        Download
                      </Button>
                    )}
                  </div>
                </div>

                {/* Progress bar */}
                {isActive && (() => {
                  const pct = model.installProgress.percent;
                  const msg = model.installProgress.message || STEP_LABELS[step];
                  const dlStr = model.installProgress.downloadedStr;
                  const isDownloading = step === 'downloading';

                  return (
                    <div className="space-y-1.5 p-2.5 rounded bg-zinc-950/80 border border-zinc-800/80">
                      <div className="flex items-center justify-between gap-3 text-[11px]">
                        <span className="text-zinc-300 font-mono truncate flex-1 font-medium">{msg}</span>
                        {dlStr && (
                          <span className="text-zinc-400 font-mono tabular-nums text-[10px] shrink-0 font-medium">
                            {dlStr}
                          </span>
                        )}
                        <span className={`font-mono tabular-nums shrink-0 px-1.5 py-0.5 rounded text-[10px] ${
                          isDownloading 
                            ? 'text-white font-bold bg-zinc-800 border border-zinc-700' 
                            : 'text-zinc-400 font-semibold'
                        }`}>
                          {pct}%
                        </span>
                      </div>
                      <div className="h-2 w-full bg-zinc-800 rounded-full overflow-hidden p-0.5 border border-zinc-700/60">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            isDownloading
                              ? 'bg-white shadow-[0_0_8px_rgba(255,255,255,0.4)]'
                              : 'bg-zinc-400'
                          }`}
                          style={{ width: `${Math.max(2, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })()}

                {/* Error message */}
                {hasError && model.installError && (
                  <div className="flex items-start gap-2 p-2 rounded bg-rose-950/30 border border-rose-900/40">
                    <AlertCircle size={12} className="text-rose-500 shrink-0 mt-0.5" />
                    <span className="text-[10px] text-rose-400 font-mono">{model.installError}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="flex justify-between items-center pt-2 border-t border-zinc-800">
          <p className="text-[10px] text-zinc-700 font-mono">Models are stored in Zenith's managed data directory (%LOCALAPPDATA%/Zenith)</p>
          <Button size="sm" onClick={() => setModelManagerModalOpen(false)}>Done</Button>
        </div>
      </div>
    </Modal>
  );
};
