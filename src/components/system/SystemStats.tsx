import React, { useEffect } from 'react';
import { useSystemStore } from '../../stores/system.store';

export const SystemStats: React.FC = () => {
  const { stats, startAutoPolling } = useSystemStore();

  useEffect(() => {
    const stop = startAutoPolling();
    return () => stop();
  }, [startAutoPolling]);

  const ramPercent =
    stats.ramTotalGb > 0 ? Math.round((stats.ramUsedGb / stats.ramTotalGb) * 100) : 0;
  const vramPercent =
    stats.vramTotalGb > 0 ? Math.round((stats.vramUsedGb / stats.vramTotalGb) * 100) : 0;

  const Bar: React.FC<{ pct: number }> = ({ pct }) => (
    <div className="h-px w-full bg-zinc-800 rounded-full overflow-hidden mt-1">
      <div
        className="h-full bg-zinc-500 transition-all duration-300"
        style={{ width: `${pct}%` }}
      />
    </div>
  );

  const Row: React.FC<{ label: string; value: string; pct: number }> = ({ label, value, pct }) => (
    <div>
      <div className="flex justify-between items-center text-[10px]">
        <span className="text-zinc-500">{label}</span>
        <span className="text-zinc-300 tabular-nums">{value}</span>
      </div>
      <Bar pct={pct} />
    </div>
  );

  return (
    <div className="p-3 bg-zinc-950 border-t border-zinc-800 text-[11px] select-none shrink-0 font-mono space-y-2.5">
      {/* Title */}
      <div className="flex items-center justify-between text-[10px] text-zinc-600 uppercase tracking-widest">
        <span>System</span>
        <span
          className={`text-[10px] ${
            stats.status === 'Ready' ? 'text-zinc-400' : 'text-zinc-600'
          }`}
        >
          {stats.status}
        </span>
      </div>

      {/* GPU */}
      <Row
        label={stats.gpuName.length > 24 ? stats.gpuName.slice(0, 22) + '…' : stats.gpuName}
        value={`${stats.gpuUsagePercent}%`}
        pct={stats.gpuUsagePercent}
      />

      {/* CPU */}
      <Row label="CPU" value={`${stats.cpuUsagePercent}%`} pct={stats.cpuUsagePercent} />

      {/* RAM */}
      <Row
        label="RAM"
        value={`${stats.ramUsedGb} / ${stats.ramTotalGb} GB`}
        pct={ramPercent}
      />

      {/* VRAM (only shown when GPU is detected) */}
      {stats.vramTotalGb > 0 && (
        <Row
          label="VRAM"
          value={`${stats.vramUsedGb} / ${stats.vramTotalGb} GB`}
          pct={vramPercent}
        />
      )}

      {/* Backend */}
      <div className="pt-1 border-t border-zinc-900 text-[10px] text-zinc-700">
        Backend: <span className="text-zinc-500">{stats.backend}</span>
      </div>
    </div>
  );
};
