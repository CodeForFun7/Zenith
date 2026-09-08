export type ComputeBackend = 'CUDA' | 'ROCm' | 'DirectML' | 'Metal' | 'CPU';

export interface SystemTelemetry {
  gpuName: string;
  hasCuda: boolean;
  gpuUsagePercent: number;
  gpuTempCelsius?: number;
  cpuModel: string;
  cpuUsagePercent: number;
  cpuCores: number;
  ramUsedGb: number;
  ramTotalGb: number;
  vramUsedGb: number;
  vramTotalGb: number;
  backend: ComputeBackend;
  status: 'Ready' | 'Processing' | 'Cooling' | 'Throttled';
  license: 'Community' | 'Pro' | 'Enterprise';
}
