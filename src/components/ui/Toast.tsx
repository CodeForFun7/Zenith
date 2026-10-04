import React from 'react';
import { useUiStore } from '../../stores/ui.store';
import { CheckCircle2, AlertTriangle, AlertCircle, Info, X } from 'lucide-react';

export const ToastContainer: React.FC = () => {
  const { toasts, removeToast } = useUiStore();

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 max-w-sm pointer-events-none">
      {toasts.map((t) => {
        const icon = {
          success: <CheckCircle2 size={13} className="text-zinc-300 shrink-0" />,
          warning: <AlertTriangle size={13} className="text-zinc-400 shrink-0" />,
          error:   <AlertCircle size={13} className="text-rose-400 shrink-0" />,
          info:    <Info size={13} className="text-zinc-400 shrink-0" />,
        }[t.type];

        return (
          <div
            key={t.id}
            className="pointer-events-auto flex items-center justify-between gap-3 px-3 py-2 rounded bg-zinc-900 border border-zinc-700 shadow-xl text-xs text-zinc-200"
          >
            <div className="flex items-center gap-2">
              {icon}
              <span>{t.message}</span>
            </div>
            <button
              onClick={() => removeToast(t.id)}
              className="text-zinc-600 hover:text-zinc-300 p-0.5 transition-colors"
            >
              <X size={11} />
            </button>
          </div>
        );
      })}
    </div>
  );
};
