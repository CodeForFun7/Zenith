import React, { useEffect, useState } from 'react';
import { callTauriCommand, isTauri } from '../../services/tauri.service';
import { ImageIcon } from 'lucide-react';

interface DepthMapViewerProps {
  depthPngPath: string | null;
}

export const DepthMapViewer: React.FC<DepthMapViewerProps> = ({ depthPngPath }) => {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!depthPngPath) {
      setDataUrl(null);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);

    if (isTauri()) {
      callTauriCommand<string>('read_image_data_url', { path: depthPngPath })
        .then((url) => {
          setDataUrl(url ?? null);
          setLoading(false);
        })
        .catch((err) => {
          setError(`Failed to load depth map: ${err?.message ?? String(err)}`);
          setLoading(false);
        });
    } else {
      // In dev/browser mode fall back to treating the path as a URL
      setDataUrl(depthPngPath);
      setLoading(false);
    }
  }, [depthPngPath]);

  if (!depthPngPath) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-3 text-zinc-700 select-none">
        <ImageIcon size={28} className="opacity-40" />
        <span className="text-[11px] font-mono">Depth map will appear here after generation</span>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center text-zinc-600 text-xs font-mono">
        <span className="animate-pulse">Loading depth map…</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex-1 flex items-center justify-center text-rose-500 text-[11px] font-mono px-4 text-center">
        {error}
      </div>
    );
  }

  return (
    <div className="flex-1 relative overflow-hidden bg-zinc-950 flex items-center justify-center">
      {dataUrl && (
        <img
          src={dataUrl}
          alt="Depth map"
          className="max-w-full max-h-full object-contain"
          draggable={false}
        />
      )}
      <div className="absolute bottom-2 left-2 text-[9px] font-mono text-zinc-600 select-none pointer-events-none">
        depth.png
      </div>
    </div>
  );
};
