import { balanceOf } from '../../models/balance';
import { useWifiSessionStore } from './wifiSession';
import Svg, { Polyline, Line } from 'react-native-svg';
import { Euler, Quaternion } from 'three';
import type { GlovePose } from '../visualization/GloveModel';
import { useStore } from 'zustand';

import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Screen } from '../../components/layout/Screen';
import { Badge, Card, InfoRow, ui } from '../../components/ui/Primitives';
import { Icon, type IconName } from '../../components/ui/Icon';
import { strings as t, formatNumber } from '../../i18n';
import { theme as th } from '../../theme/tokens';
import { monitorStore, useDashboardData } from './useDashboardData';
import { RobotVisualization } from '../visualization/RobotVisualization';

function Tile({ icon }: { icon: IconName }) {
  return (
    <View style={styles.tile}>
      <Icon name={icon} size={19} color={th.colors.text} />
    </View>
  );
}
function Heading({ icon, title }: { icon: IconName; title: string }) {
  return (
    <View style={ui.row}>
      <Tile icon={icon} />
      <Text style={ui.title}>{title}</Text>
    </View>
  );
}
function Metric({
  icon,
  label,
  value,
}: {
  icon: IconName;
  label: string;
  value: string;
}) {
  return (
    <Card style={styles.metric}>
      <View style={[ui.row, { gap: 7 }]}>
        <Tile icon={icon} />
        <Text style={[ui.body, { flex: 1, fontSize: 13 }]}>{label}</Text>
      </View>
      <Text
        accessibilityLabel={value}
        style={[
          styles.measurement,
          icon === 'charge' && value.length > 8 && { fontSize: 19 },
        ]}
      >
        {value === t.common.unavailable ? '—' : value}
      </Text>
    </Card>
  );
}
// v2 reports [w,x,y,z]. Assume neutral-relative local axes until mounting is verified.
function wristPose(
  q: readonly number[] | null | undefined,
): GlovePose | undefined {
  if (!q) return undefined;
  const rotation = new Quaternion(q[1], q[2], q[3], q[0]).normalize();
  const { x, y, z } = new Euler().setFromQuaternion(rotation, 'XYZ');
  return { wrist: [x, y, z] };
}
function PitchTrend({ pitch }: { pitch: number | null }) {
  const history = useStore(monitorStore, (s) => s.history);

  const available = history.length > 0 && pitch !== null;
  const scale = Math.max(1, ...history.map(Math.abs));
  return (
    <View style={{ justifyContent: 'center' }}>
      {available && (
        <Text style={ui.label}>
          {t.stream.latest} · ±{formatNumber(scale)}°
        </Text>
      )}
      <Svg
        height={155}
        width="100%"
        viewBox="0 0 300 120"
        preserveAspectRatio="none"
      >
        {[6, 33, 60, 87, 114].map((y) => (
          <Line
            key={y}
            x1="0"
            x2="300"
            y1={y}
            y2={y}
            stroke={th.colors.grid}
            strokeDasharray="1 2"
            strokeWidth={0.6}
          />
        ))}
        {available && (
          <Polyline
            stroke={th.colors.text}
            fill="none"
            strokeWidth={1.5}
            vectorEffect="non-scaling-stroke"
            points={history
              .map((v, i) =>
                [(60 - history.length + i) * 5, 60 - (v * 54) / scale].join(
                  ',',
                ),
              )
              .join(' ')}
          />
        )}
        {available && (
          <Line
            x1={295}
            x2={295}
            y1={60 - (history[history.length - 1]! * 54) / scale - 2}
            y2={60 - (history[history.length - 1]! * 54) / scale + 2}
            stroke={th.colors.highlight}
            strokeWidth={3}
          />
        )}
      </Svg>
      {!available && (
        <Text
          style={[
            ui.body,
            {
              position: 'absolute',
              alignSelf: 'center',
              padding: 10,
              backgroundColor: th.colors.surface,
            },
          ]}
        >
          {t.monitor.noTelemetry}
        </Text>
      )}
    </View>
  );
}
export function Dashboard() {
  const { width } = useWindowDimensions();
  const wide = width >= 800;
  const { simulation, telemetry, connection, freshness, chargingLabel } =
    useDashboardData();
  const status = telemetry?.status;
  const phase = useWifiSessionStore((s) => s.demoPhase);
  const balance = balanceOf(telemetry);
  const color = th.colors.balance[balance];
  const alarm = balance === 'loss' || balance === 'tilted';

  const pitch = status?.measuredPitch ?? telemetry?.tiltAngleDeg ?? null;
  const error = useStore(monitorStore, (s) => s.error);
  const metrics = (
    <View
      style={{ flexDirection: wide ? 'row' : 'column', gap: th.spacing.md }}
    >
      <View style={[styles.pair, wide && { flexBasis: 0 }]}>
        <Metric
          icon="angle"
          label={
            status?.measuredPitch != null ? t.stream.measure : t.monitor.tilt
          }
          value={
            pitch == null ? t.common.unavailable : formatNumber(pitch) + '°'
          }
        />
        <Metric
          icon="motion"
          label={t.wifi.speed}
          value={
            status?.speedMps == null
              ? t.common.unavailable
              : formatNumber(status.speedMps, 3) + ' m/s'
          }
        />
      </View>
      <View style={[styles.pair, wide && { flexBasis: 0 }]}>
        <Metric
          icon="direction"
          label={t.wifi.yaw}
          value={
            status?.yawDeg == null
              ? t.common.unavailable
              : formatNumber(status.yawDeg) + '°'
          }
        />
        <Metric
          icon="charge"
          label={t.monitor.charging}
          value={chargingLabel}
        />
      </View>
    </View>
  );
  return (
    <Screen title={t.nav.monitor}>
      {phase && (
        <Text style={[ui.label, { color: th.colors.highlight }]}>
          {t.phases[phase]}
        </Text>
      )}
      {status?.mode === 'GUVENLI' && (
        <Text
          accessibilityRole="alert"
          style={[ui.body, { color: th.colors.error }]}
        >
          {t.stream.safe}
        </Text>
      )}
      {error && (
        <Text
          accessibilityRole="alert"
          style={[ui.body, { color: th.colors.error }]}
        >
          {error}
        </Text>
      )}
      {connection === 'connected' && freshness !== 'fresh' && (
        <Text
          accessibilityRole="alert"
          style={[ui.body, { color: th.colors.error }]}
        >
          {freshness === 'interrupted'
            ? t.wifi.interrupted
            : t.wifi.waitingPacket}
        </Text>
      )}
      {!wide && metrics}
      <View
        style={[styles.columns, { flexDirection: wide ? 'row' : 'column' }]}
      >
        <Card
          style={{
            flex: wide ? 1 : undefined,
            minWidth: 0,
            backgroundColor: th.colors.modelPanel,
          }}
        >
          <View style={ui.between}>
            <Heading icon="robot" title={t.monitor.robot} />
            <View
              style={[
                ui.row,
                {
                  gap: 6,
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: 20,
                  backgroundColor: color + '12',
                },
              ]}
            >
              <View
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: 4,
                  backgroundColor: color,
                }}
              />
              <Text
                accessibilityRole={alarm ? 'alert' : 'text'}
                style={{
                  color,
                  fontSize: alarm ? 16 : 12,
                  fontWeight: alarm ? '700' : '500',
                }}
              >
                {balance === 'unknown' ? t.balance.title + ' · ' : ''}
                {t.balance[balance]}
              </Text>
            </View>
          </View>
          <RobotVisualization
            caption={
              balance !== 'unknown' && (
                <Text style={[ui.label, { color }]}>
                  {balance === 'tilted'
                    ? simulation
                      ? t.common.simulation
                      : t.balance.confirmed
                    : t.balance.estimate}
                  {alarm && pitch != null && pitch !== 0
                    ? ' · ' + (pitch > 0 ? t.balance.forward : t.balance.back)
                    : ''}
                </Text>
              )
            }
            state={{
              balance,
              wheelAngles: status?.measurements?.slice(0, 2) ?? null,
              tiltAngleDeg: pitch,
              charging: telemetry?.charging ?? null,
              yawRad:
                status?.yawDeg == null ? null : (status.yawDeg * Math.PI) / 180,
              motion: 'unknown',
              stale: telemetry?.tiltAngleDeg == null,
            }}
          />
        </Card>
        <Card
          style={{
            flex: wide ? 1 : undefined,
            minWidth: 0,
            backgroundColor: th.colors.modelPanel,
          }}
        >
          <View style={ui.between}>
            <Heading icon="glove" title={t.glove.title} />
            <Badge
              label={
                status?.gloveConnected == null
                  ? t.common.unavailable
                  : status.gloveConnected
                    ? t.connection.connected
                    : t.connection.disconnected
              }
              muted={!status?.gloveConnected}
            />
          </View>
          {status?.gesture && (
            <Text style={ui.body}>
              {t.wifi.gesture} · {status.gesture}
            </Text>
          )}
          <RobotVisualization
            kind="glove"
            glovePose={wristPose(status?.quaternion)}
            state={{
              tiltAngleDeg: null,
              charging: null,
              yawRad: null,
              motion: 'unknown',
              stale: true,
            }}
          />
        </Card>
      </View>
      {wide && metrics}
      <View
        style={[styles.columns, { flexDirection: wide ? 'row' : 'column' }]}
      >
        <Card style={{ flex: wide ? 2 : undefined, minWidth: 0 }}>
          <Heading icon="monitor" title={t.monitor.telemetry} />
          <PitchTrend pitch={pitch} />
          {status?.pitchRate != null && (
            <InfoRow
              label={t.wifi.pitchRate}
              value={formatNumber(status.pitchRate) + ' °/s'}
            />
          )}
          {status?.yawRate != null && (
            <InfoRow
              label={t.wifi.yawRate}
              value={formatNumber(status.yawRate) + ' °/s'}
            />
          )}
        </Card>
        <Card style={{ flex: wide ? 1 : undefined, minWidth: 0, gap: 6 }}>
          <Heading icon="logs" title={t.monitor.summary} />
          <InfoRow label={t.monitor.motion} value={t.monitor.cameraRequired} />
          {status?.batteryV != null && (
            <InfoRow
              label={t.wifi.voltage}
              value={formatNumber(status.batteryV, 2) + ' V'}
            />
          )}
          {telemetry?.batteryLevelPercent !== undefined && (
            <InfoRow
              label={t.monitor.battery}
              value={'%' + formatNumber(telemetry.batteryLevelPercent, 0)}
            />
          )}
          <InfoRow
            label={t.monitor.source}
            value={
              telemetry
                ? simulation
                  ? t.common.simulation
                  : t.monitor.sourceRobot
                : t.common.unavailable
            }
          />
          {status?.mode && <InfoRow label={t.wifi.mode} value={status.mode} />}
          {status?.reason && (
            <InfoRow label={t.wifi.reason} value={status.reason} />
          )}
          {status?.measuredPitch != null && telemetry?.tiltAngleDeg != null && (
            <InfoRow
              label={t.stream.estimate}
              value={formatNumber(telemetry.tiltAngleDeg) + '°'}
            />
          )}
          {status?.pathM != null && (
            <InfoRow
              label={t.wifi.pathM}
              value={formatNumber(status.pathM, 3) + ' m'}
            />
          )}
          {status?.appliedV && (
            <InfoRow
              label={t.wifi.applied}
              value={
                status.appliedV.map((x) => formatNumber(x, 2)).join(' / ') +
                ' V'
              }
            />
          )}
          {status?.sequence != null && (
            <InfoRow
              label={phase === 'recording' ? t.phases.recording : 'UDP · RBT1'}
              value={'#' + status.sequence}
            />
          )}
          <InfoRow
            label={phase ? t.wifi.playback : t.monitor.interval}
            value={phase ? '10 Hz' : t.monitor.intervalValue}
          />
          <InfoRow
            label={t.monitor.connection}
            value={simulation ? t.common.simulation : t.connection[connection]}
          />
        </Card>
      </View>
    </Screen>
  );
}
const styles = StyleSheet.create({
  columns: { gap: th.spacing.md },
  pair: {
    flexDirection: 'row',
    flexGrow: 1,
    flexBasis: 'auto',
    gap: th.spacing.md,
    minWidth: 0,
  },
  tile: {
    width: 32,
    height: 32,
    backgroundColor: th.colors.elevated,
    justifyContent: 'center',
    alignItems: 'center',
  },
  metric: { flex: 1, minWidth: 0, padding: 12 },
  measurement: {
    fontSize: 25,
    fontWeight: '500',
    color: th.colors.text,
    letterSpacing: -0.8,
    fontVariant: ['tabular-nums'],
  },
});
