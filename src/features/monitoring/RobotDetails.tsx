import { Text } from 'react-native';
import { Card, InfoRow, ui } from '../../components/ui/Primitives';
import { formatNumber, strings as t } from '../../i18n';
import type { RobotStatus } from '../../models/telemetry';
export function RobotDetails({ status: s }: { status: RobotStatus }) {
  const w = t.wifi;
  const a = t.stream;
  const y = s.measurements;
  const row = (
    label: string,
    value: string | number | boolean | readonly number[] | null,
    unit = '',
  ) => {
    if (value == null) return null;
    const formatted =
      typeof value === 'boolean'
        ? value
          ? w.yes
          : w.no
        : typeof value === 'string'
          ? value
          : typeof value === 'number'
            ? formatNumber(value, Number.isInteger(value) ? 0 : 3)
            : value
                .map((x) => formatNumber(x, Number.isInteger(x) ? 0 : 2))
                .join(' / ');
    return <InfoRow label={label} value={formatted + unit} />;
  };
  return (
    <>
      <Card>
        <Text style={ui.title}>{t.monitor.summary}</Text>
        {row(w.mode, s.mode)}
        {row(w.reason, s.reason)}
        {row(a.seq, s.sequence ?? null)}
        {row(a.measure, s.measuredPitch, '°')}
        {s.reference &&
          row(
            a.ref,
            formatNumber(s.reference[0]!, 3) +
              ' m / ' +
              formatNumber(s.reference[1]!) +
              '°',
          )}
        {s.batteryMeasured === false && <Text style={ui.label}>{a.fixed}</Text>}
        {row(w.posture, s.posture)}
        {row(w.tilted, s.tilted)}
        {row(w.yaw, s.yawDeg, '°')}
        {row(w.roll, s.rollDeg, '°')}
        {row(w.pitchRate, s.pitchRate, ' °/s')}
        {row(w.yawRate, s.yawRate, ' °/s')}
        {row(w.pathM, s.pathM, ' m')}
        {row(w.speed, s.speedMps, ' m/s')}
        {row(w.balance, s.balanceMs, ' ms')}
        {row(w.falls, s.falls)}
        {row(w.voltage, s.batteryV, ' V')}
        {row(w.charger, s.charger)}
        {row(w.warning, s.warning)}
        {row(w.glove, s.gloveConnected)}
        {row(w.gesture, s.gesture)}
        {row(w.requestedSpeed, s.requestedSpeed, ' m/s')}
        {row(w.requestedTurn, s.requestedTurn, ' °/s')}
      </Card>
      {[
        s.measurements,
        s.appliedV,
        s.requestedV,
        s.encoders,
        s.acceleration,
        s.gyro,
        s.cycleUs,
        s.imu,
      ].some((x) => x != null) && (
        <Card>
          <Text style={ui.title}>{w.motors}</Text>
          {row(w.applied, s.appliedV, ' V')}
          {row(w.requested, s.requestedV, ' V')}
          {row(w.encoders, s.encoders)}
          {row(w.acceleration, s.acceleration, ' m/s²')}
          {row(w.gyro, s.gyro, ' rad/s')}
          {row(w.cycle, s.cycleUs, ' µs')}
          {row(w.imu, s.imu)}
          {row('ADS1115', s.ads)}
          {row(a.wheels, y?.slice(0, 2) ?? null, ' rad')}
          {row(a.rates, y ? [y[2]!, y[5]!] : null, ' rad/s')}
          {row(a.accel, y?.slice(3, 5) ?? null, ' m/s²')}
          {row(a.raw, s.rawImu ?? null, ' LSB')}
          {row(a.max, s.maxCycleUs, ' µs')}
          {row(a.missed, s.missed)}
          {row(a.accepted, s.accepted)}
          {row('NIS', s.nis)}
          {row(a.tel, s.stream)}
        </Card>
      )}
    </>
  );
}
