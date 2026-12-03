import { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useStore } from 'zustand';
import { Screen } from '../src/components/layout/Screen';
import {
  Badge,
  Button,
  Card,
  InfoRow,
  ui,
} from '../src/components/ui/Primitives';
import { Icon } from '../src/components/ui/Icon';
import { theme } from '../src/theme/tokens';
import { strings as t, formatNumber } from '../src/i18n';
import {
  monitorStore,
  useDashboardData,
} from '../src/features/monitoring/useDashboardData';
import {
  connectWifi,
  disconnectWifi,
  resetWifiUrl,
  useWifiSessionStore,
} from '../src/features/monitoring/wifiSession';
import {
  DEFAULT_ESP32_HOST,
  DEFAULT_ESP32_PATH,
  DEFAULT_ESP32_PORT,
  DEFAULT_ESP32_SSID,
  DEFAULT_ESP32_WS_URL,
} from '../src/services/telemetry/WifiTelemetryProvider';

export default function Connection() {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const wide = useWindowDimensions().width >= 1100;
  const { connection, telemetry, freshness } = useDashboardData();
  const source = useStore(monitorStore, (s) => s.latestTelemetry?.source);
  const error = useStore(monitorStore, (s) => s.error);
  const url = useWifiSessionStore((s) => s.url);
  const setUrl = useWifiSessionStore((s) => s.setUrl);

  const isActive =
    connection === 'connected' ||
    connection === 'connecting' ||
    connection === 'reconnecting';

  const sourceLabel = !telemetry
    ? t.common.unavailable
    : source === 'wifi'
      ? t.wifi.wifi
      : source === 'ble'
        ? t.wifi.ble
        : t.common.simulation;

  const receptionValue =
    connection !== 'connected'
      ? t.wifi.noReception
      : freshness === 'interrupted'
        ? t.wifi.interrupted
        : telemetry
          ? t.wifi.packetReceived
          : t.wifi.waitingPacket;

  const requirementsBadge =
    connection !== 'connected'
      ? { label: t.wifi.pending, muted: true }
      : freshness === 'fresh'
        ? { label: t.wifi.fresh, muted: false }
        : freshness === 'interrupted'
          ? { label: t.wifi.interrupted, muted: false }
          : { label: t.wifi.waitingPacket, muted: true };

  return (
    <Screen title={t.wifi.title}>
      <View style={ui.between}>
        <View style={ui.row}>
          <Icon name="connection" color={theme.colors.accent} size={28} />
          <Text style={ui.title}>{t.wifi.protocol}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.wifi.settings}
          accessibilityState={{ expanded: settingsOpen }}
          onPress={() => setSettingsOpen((v) => !v)}
          style={({ pressed }) => ({
            minWidth: 48,
            minHeight: 48,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 12,
            backgroundColor: theme.colors.surface,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <Icon name="settings" />
        </Pressable>
      </View>

      {settingsOpen && (
        <Card>
          <View style={ui.between}>
            <Text accessibilityRole="header" style={ui.title}>
              {t.wifi.settings}
            </Text>
            <Button
              secondary
              label={t.common.close}
              onPress={() => setSettingsOpen(false)}
            />
          </View>
          <InfoRow label={t.settings.theme} value={t.settings.dark} />
          <InfoRow label={t.settings.units} value={t.settings.unitsValue} />
          <InfoRow
            label={t.settings.language}
            value={t.settings.languageValue}
          />
          <InfoRow label={t.settings.version} value="0.2.0" />
        </Card>
      )}

      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 20 }}>
        <View style={{ flex: wide ? 1 : undefined, gap: 20 }}>
          <Card>
            <View style={ui.between}>
              <Text style={ui.title}>{t.wifi.device}</Text>
              <Badge
                label={t.connection[connection]}
                muted={connection !== 'connected'}
              />
            </View>
            <Text style={ui.body}>{t.wifi.networkNote}</Text>
            <View style={styles.field}>
              <Text style={ui.label}>{t.wifi.addressLabel}</Text>
              <TextInput
                accessibilityLabel={t.wifi.addressLabel}
                value={url}
                onChangeText={setUrl}
                placeholder={t.wifi.addressPlaceholder}
                placeholderTextColor={theme.colors.muted}
                editable={!isActive}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                style={[styles.input, isActive && styles.inputDisabled]}
              />
            </View>
            <View style={[ui.row, { flexWrap: 'wrap' }]}>
              {isActive ? (
                <Button
                  secondary
                  label={t.wifi.disconnect}
                  onPress={() => void disconnectWifi()}
                />
              ) : (
                <Button
                  label={t.wifi.connect}
                  onPress={() => void connectWifi(url)}
                />
              )}
              {!isActive && url.trim() !== DEFAULT_ESP32_WS_URL && (
                <Button
                  secondary
                  label={t.wifi.resetAddress}
                  onPress={resetWifiUrl}
                />
              )}
            </View>
            {error && (
              <Text
                accessibilityRole="alert"
                style={[ui.body, { color: theme.colors.error }]}
              >
                {error}
              </Text>
            )}
          </Card>

          <Card>
            <Text style={ui.title}>{t.wifi.statusDetails}</Text>
            <InfoRow
              label={t.wifi.transport}
              value={t.connection[connection]}
            />
            <InfoRow
              label={t.wifi.endpoint}
              value={url.trim() || DEFAULT_ESP32_WS_URL}
            />
            <InfoRow label={t.wifi.reception} value={receptionValue} />
            <InfoRow
              label={t.wifi.lastError}
              value={error ?? t.wifi.noError}
            />
          </Card>
        </View>

        <View style={{ flex: wide ? 1 : undefined, gap: 20 }}>
          <Card>
            <Text style={ui.title}>{t.wifi.live}</Text>
            {!telemetry && <Text style={ui.body}>{t.wifi.noPacket}</Text>}
            <InfoRow label={t.wifi.source} value={sourceLabel} />
            <InfoRow
              label={t.monitor.tilt}
              value={
                telemetry
                  ? `${formatNumber(telemetry.tiltAngleDeg)}°`
                  : t.common.unavailable
              }
            />
            <InfoRow
              label={t.monitor.charging}
              value={
                telemetry
                  ? telemetry.charging
                    ? t.monitor.chargingOn
                    : t.monitor.chargingOff
                  : t.common.unavailable
              }
            />
            {telemetry?.batteryLevelPercent !== undefined && (
              <InfoRow
                label={t.monitor.battery}
                value={`%${formatNumber(telemetry.batteryLevelPercent, 0)}`}
              />
            )}
            {telemetry && (
              <InfoRow
                label={t.wifi.timestamp}
                value={new Date(telemetry.timestamp).toLocaleString('tr-TR')}
              />
            )}
          </Card>

          <Card>
            <Text style={ui.title}>{t.wifi.properties}</Text>
            <InfoRow
              label={t.wifi.technology}
              value={t.wifi.technologyValue}
            />
            <InfoRow label={t.wifi.defaultSsid} value={DEFAULT_ESP32_SSID} />
            <InfoRow
              label={t.wifi.defaultHostPort}
              value={`${DEFAULT_ESP32_HOST} · ${DEFAULT_ESP32_PORT}`}
            />
            <InfoRow label={t.wifi.path} value={DEFAULT_ESP32_PATH} />
            <InfoRow label={t.wifi.format} value={t.wifi.formatValue} />
            <InfoRow label={t.wifi.payload} value={t.wifi.payloadValue} />
            <InfoRow label={t.wifi.batteryField} value={t.wifi.batteryOptional} />
          </Card>

          <Card>
            <View style={ui.between}>
              <Text style={ui.title}>{t.wifi.requirements}</Text>
              <Badge
                muted={requirementsBadge.muted}
                label={requirementsBadge.label}
              />
            </View>
            <InfoRow
              label={t.wifi.targetRate}
              value={t.wifi.targetRateValue}
            />
            <InfoRow
              label={t.wifi.interruption}
              value={t.wifi.interruptionValue}
            />
            <Text style={ui.label}>{t.wifi.checkNote}</Text>
          </Card>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  field: { gap: theme.spacing.sm },
  input: {
    minHeight: theme.layout.minimumTarget,
    backgroundColor: theme.colors.elevated,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radius.sm,
    color: theme.colors.text,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
  },
  inputDisabled: {
    opacity: theme.states.disabledOpacity,
  },
});
