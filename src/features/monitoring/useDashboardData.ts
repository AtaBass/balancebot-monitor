import { useUdp } from './udp';
import { overlaySample } from '../../services/telemetry/rbt1';
import { strings as t } from '../../i18n';
import { useStore } from 'zustand';
import { createMonitorStore } from '../../stores/monitorStore';
export const monitorStore = createMonitorStore();
/** Display accepted provider data only; connection loss never becomes a zero reading. */
export function useDashboardData() {
  const sample = useStore(monitorStore, (s) => s.latestTelemetry);
  const connection = useStore(monitorStore, (s) => s.connection);
  const freshness = useStore(monitorStore, (s) => s.freshness);
  const current =
    connection === 'connected' && freshness === 'fresh' ? sample : null;
  const row = useUdp((s) => s.row);
  const data =
    current?.source === 'wifi' && row
      ? overlaySample(current.data, row)
      : current?.data;
  const chargingLabel =
    data?.status?.charge === 'DOLU'
      ? t.wifi.full
      : data?.status?.charge === 'HATA'
        ? t.wifi.fault
        : data?.charging == null
          ? t.common.unavailable
          : data.charging
            ? t.monitor.chargingOn
            : t.monitor.chargingOff;
  return {
    chargingLabel,
    simulation: sample?.source === 'simulation',
    telemetry: data ?? null,
    connection,
    freshness,
  };
}
