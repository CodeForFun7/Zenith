import { SystemTelemetry } from '../types/system';
import { callTauriCommand } from './tauri.service';

export async function fetchSystemTelemetry(): Promise<SystemTelemetry> {
  const nativeStats = await callTauriCommand<any>('get_system_stats');
  if (nativeStats) {
    return {
      gpuName: nativeStats.gpu_name || 'Unknown GPU',
      hasCuda: nativeStats.has_cuda ?? false,
      gpuUsagePercent: Math.round(nativeStats.gpu_usage ?? 0),
      gpuTempCelsius: 0, // not reported by nvidia-smi query here
      cpuModel: nativeStats.cpu_model || 'Unknown CPU',
      cpuUsagePercent: Math.round(nativeStats.cpu_usage ?? 0),
      cpuCores: 0,
      ramUsedGb: parseFloat((nativeStats.ram_used_gb ?? 0).toFixed(1)),
      ramTotalGb: parseFloat((nativeStats.ram_total_gb ?? 0).toFixed(1)),
      vramUsedGb: parseFloat((nativeStats.vram_used_gb ?? 0).toFixed(1)),
      vramTotalGb: parseFloat((nativeStats.vram_total_gb ?? 0).toFixed(1)),
      backend: nativeStats.backend || 'CPU',
      status: (nativeStats.status as any) || 'Ready',
      license: 'Pro',
    };
  }

  // Not in Tauri — return blank/zeroed stats rather than fake numbers
  return {
    gpuName: 'N/A',
    hasCuda: false,
    gpuUsagePercent: 0,
    gpuTempCelsius: 0,
    cpuModel: 'N/A',
    cpuUsagePercent: 0,
    cpuCores: 0,
    ramUsedGb: 0,
    ramTotalGb: 0,
    vramUsedGb: 0,
    vramTotalGb: 0,
    backend: 'CPU' as const,
    status: 'Ready' as const,
    license: 'Pro' as const,
  };
}
