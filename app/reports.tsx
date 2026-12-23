import { useCallback, useState } from 'react';
import { loadReports, useReports } from '../src/features/evaluation/history';
import { outcome } from '../src/features/evaluation/output';
import { EvidenceView } from '../src/features/evaluation/EvidenceView';
import { router, useFocusEffect } from 'expo-router';
import { Text, View } from 'react-native';
import { Screen } from '../src/components/layout/Screen';
import { Button, InfoRow, Card, ui } from '../src/components/ui/Primitives';
import { Icon } from '../src/components/ui/Icon';
import { strings as t, formatNumber } from '../src/i18n';
import { theme as th } from '../src/theme/tokens';
export default function Reports() {
  const { items, error, pending, corrupt } = useReports();
  const [opened, setOpened] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  useFocusEffect(
    useCallback(() => {
      void loadReports();
    }, []),
  );
  const c = t.tests;
  return (
    <Screen title={t.reports.title}>
      <View style={ui.between}>
        <Text style={ui.title}>{t.reports.history}</Text>
        <Text style={ui.label}>
          {items.length} · {t.reports.count}
        </Text>
      </View>
      {corrupt && <Text style={ui.body}>{c.corrupt}</Text>}
      {error && <Text style={ui.body}>{c.saveError}</Text>}
      {pending > 0 && <Text style={ui.body}>{c.saving}</Text>}
      {items.map((r) => (
        <Card key={r.id}>
          <View style={ui.between}>
            <Text style={ui.title}>{c.tasks[r.task].title}</Text>
            <Text style={ui.label}>
              {new Date(r.startedAt).toLocaleString('tr-TR')} ·{' '}
              {r.source === 'simulation'
                ? t.common.simulation
                : r.source.toUpperCase()}
            </Text>
          </View>
          <Text
            style={[
              ui.title,
              { color: r.failed ? th.colors.error : th.colors.text },
            ]}
          >
            {outcome(r)}
          </Text>
          <Text style={ui.body}>{c.reasons[r.reason]}</Text>
          <Text style={ui.label}>
            {r.id.startsWith('sealed-') ? c.verified : c.legacy}
          </Text>
          {r.id.startsWith('sealed-') &&
            r.violations?.map((v) => (
              <Text style={ui.label} key={v.reason}>
                +{Math.round(v.at)} ms · {c.reasons[v.reason]}
              </Text>
            ))}
          {r.id.startsWith('sealed-') && r.calibration && (
            <InfoRow
              label={t.camera.calibration}
              value={r.calibration.width + ' × ' + r.calibration.length + ' cm'}
            />
          )}
          {r.targetMs != null && (
            <InfoRow
              label={c.waitTime}
              value={formatNumber(r.targetMs / 1000) + ' s'}
            />
          )}
          {r.dockMs != null && (
            <InfoRow
              label={c.dockTime}
              value={formatNumber(r.dockMs / 1000) + ' s'}
            />
          )}
          {r.chargeDelayMs != null && (
            <InfoRow
              label={c.delay}
              value={formatNumber(r.chargeDelayMs / 1000) + ' s'}
            />
          )}
          <InfoRow
            label={c.elapsed}
            value={formatNumber(r.durationMs / 1000) + ' s'}
          />
          {r.task === 'robot-guidance' && (
            <InfoRow
              label={c.direction}
              value={t.camera.motions[r.direction]}
            />
          )}
          {r.distanceCm != null && (
            <InfoRow
              label={t.camera.distance}
              value={formatNumber(r.distanceCm) + ' cm'}
            />
          )}
          <InfoRow
            label={c.observations}
            value={String(r.observations.length)}
          />
          {!!r.observations.length && (
            <Button
              secondary
              label={opened === r.id ? c.hide : c.details}
              onPress={() => {
                setPage(0);
                setOpened(opened === r.id ? null : r.id);
              }}
            />
          )}
          {opened === r.id && (
            <>
              {r.id.startsWith('sealed-') && (
                <EvidenceView key={r.id} id={r.id} />
              )}
              {r.observations.slice(page * 10, page * 10 + 10).map((o, i) => (
                <InfoRow
                  key={i}
                  label={
                    Math.round(o.at) + ' ms · ' + t.camera.motions[o.motion]
                  }
                  value={[
                    o.parcel ? c.briefParcel[o.parcel] : '',
                    o.battery != null ? '%' + o.battery : '',
                    o.pitch == null ? '—' : formatNumber(o.pitch) + '°',
                    o.charging == null
                      ? t.common.unavailable
                      : o.charging
                        ? t.monitor.chargingOn
                        : t.monitor.chargingOff,
                    o.distanceCm == null
                      ? ''
                      : formatNumber(o.distanceCm) + ' cm',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                />
              ))}
              <View style={ui.between}>
                <Button
                  secondary
                  label={t.logs.older}
                  disabled={!page}
                  onPress={() => setPage(page - 1)}
                />
                <Button
                  secondary
                  label={t.logs.newer}
                  disabled={(page + 1) * 10 >= r.observations.length}
                  onPress={() => setPage(page + 1)}
                />
              </View>
            </>
          )}
        </Card>
      ))}
      {!items.length && (
        <Card>
          <View style={{ alignItems: 'center', paddingVertical: 60, gap: 20 }}>
            <View
              style={{
                padding: 22,
                backgroundColor: th.colors.elevated,
                borderRadius: 24,
              }}
            >
              <Icon name="reports" size={42} color={th.colors.accent} />
            </View>
            <Text style={[ui.title, { textAlign: 'center' }]}>
              {t.reports.empty}
            </Text>
            <Text style={[ui.body, { textAlign: 'center', maxWidth: 440 }]}>
              {t.reports.body}
            </Text>
            <View>
              <Button
                label={t.reports.action}
                onPress={() => router.push('/tests')}
                icon="arrow"
              />
            </View>
          </View>
        </Card>
      )}
      <Text style={ui.body}>{t.reports.immutable}</Text>
    </Screen>
  );
}
