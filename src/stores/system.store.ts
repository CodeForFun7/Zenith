import { create } from 'zustand';
import { SystemTelemetry } from '../types/system';
import { fetchSystemTelemetry } from '../services/system.service';

interface SystemState {
  stats: SystemTelemetry;
  pollingActive: boolean;
  pollTelemetry: () => Promise<void>;
  startAutoPolling: () => () => void;
}

export const useSystemStore = create<SystemState>((set) => ({
  stats: {
    gpuName: 'Loading...',
    hasCuda: false,
    gpuUsagePercent: 0,
    gpuTempCelsius: 0,
    cpuModel: 'Loading...',
    cpuUsagePercent: 0,
    cpuCores: 0,
    ramUsedGb: 0,
    ramTotalGb: 0,
    vramUsedGb: 0,
    vramTotalGb: 0,
    backend: 'CPU' as const,
    status: 'Ready' as const,
    license: 'Pro' as const,
  },
  pollingActive: false,

  pollTelemetry: async () => {
    try {
      const stats = await fetchSystemTelemetry();
      set({ stats });
    } catch (e) {
      console.warn('System telemetry fetch failed', e);
    }
  },

  startAutoPolling: () => {
    set({ pollingActive: true });
    const interval = setInterval(async () => {
      try {
        const stats = await fetchSystemTelemetry();
        set({ stats });
      } catch (err) {
        // ignore
      }
    }, 2500);

    return () => {
      clearInterval(interval);
      set({ pollingActive: false });
    };
  },
}));
