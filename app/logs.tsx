import { useEffect, useState } from 'react';
import { ScrollView, Pressable, Text, View } from 'react-native';
import { Screen } from '../src/components/layout/Screen';
import {
  Card,
  Badge,
  Button,
  InfoRow,
  ui,
} from '../src/components/ui/Primitives';
import { strings as t, formatNumber } from '../src/i18n';
import {
  loadLogs,
  readPage,
  readUdp,
  pageSize,
  useLogs,
  type Entry,
  type LogSession,
} from '../src/features/logs/recorder';
import { theme } from '../src/theme/tokens';
const l = t.logs;
const date = (at: number) => new Date(at).toLocaleString('tr-TR');
function Csv({ session: s }: { session: LogSession }) {
  const [page, setPage] = useState(0);
  const [csv, setCsv] = useState('');
  useEffect(() => {
    let active = true;
    readUdp(s.id, page)
      .then((v) => {
        if (active) setCsv(v);
      })
      .catch(() => {
        if (active) setCsv(l.error);
      });
    return () => {
      active = false;
    };
  }, [s.id, page]);
  return (
    <View style={ui.stack}>
      <Text style={ui.title}>{t.stream.csv}</Text>
      <View style={ui.between}>
        <Button
          secondary
          label={l.older}
          disabled={page === 0}
          onPress={() => {
            setCsv('');
            setPage(page - 1);
          }}
        />
        <Text style={ui.label}>
          {page + 1} / {s.udpPages}
        </Text>
        <Button
          secondary
          label={l.newer}
          disabled={page + 1 === (s.udpPages ?? 0)}
          onPress={() => {
            setCsv('');
            setPage(page + 1);
          }}
        />
      </View>
      <ScrollView horizontal>
        <Text selectable style={ui.label}>
          {csv || l.loading}
        </Text>
      </ScrollView>
    </View>
  );
}
function Packets({ session: s }: { session: LogSession }) {
  const last = Math.floor((s.count - 1) / pageSize);
  const [selected, setPage] = useState<number | null>(null);
  const index = selected ?? last;
  const [rows, setRows] = useState<Entry[]>([]);
  const [error, setError] = useState(false);
  const [detail, setDetail] = useState<number | null>(null);
  const count = Math.min(s.count, (index + 1) * pageSize);
  useEffect(() => {
    let valid = true;
    readPage(s.id, index)
      .then((entries) => {
        if (valid) {
          setRows(entries.reverse());
          setError(false);
        }
      })
      .catch(() => {
        if (valid) setError(true);
      });
    return () => {
      valid = false;
    };
  }, [s.id, index, count]);
  return (
    <View style={ui.stack}>
      <View style={ui.between}>
        <Button
          secondary
          label={l.older}
          disabled={index === 0}
          onPress={() => setPage(index - 1)}
        />
        <Text style={ui.label}>
          {index + 1} / {last + 1}
        </Text>
        <Button
          secondary
          label={l.newer}
          disabled={index === last}
          onPress={() => setPage(index + 1 === last ? null : index + 1)}
        />
      </View>
      {error ? (
        <Text accessibilityRole="alert" style={ui.body}>
          {l.error}
        </Text>
      ) : (
        rows.map(({ at, sample }, i) => {
          const d = sample.data;
          const id = count - i;
          return (
            <View
              key={id}
              style={{
                borderTopWidth: 1,
                borderColor: theme.colors.border,
                paddingVertical: 10,
                gap: 8,
              }}
            >
              <View style={ui.between}>
                <Text style={ui.label}>
                  #{id} · {date(at)}
                </Text>
                <Text style={ui.title}>
                  {d.tiltAngleDeg == null
                    ? t.common.unavailable
                    : formatNumber(d.tiltAngleDeg) + '°'}
                </Text>
              </View>
              <Text style={ui.body}>
                {t.monitor.charging} ·{' '}
                {d.status?.charge === 'DOLU'
                  ? t.wifi.full
                  : d.status?.charge === 'HATA'
                    ? t.wifi.fault
                    : d.charging === null
                      ? t.common.unavailable
                      : d.charging
                        ? t.monitor.chargingOn
                        : t.monitor.chargingOff}
                {d.status?.yawDeg != null &&
                  '   ·   ' +
                    t.wifi.yaw +
                    ' ' +
                    formatNumber(d.status.yawDeg) +
                    '°'}
                {d.batteryLevelPercent != null &&
                  '   ·   %' + d.batteryLevelPercent}
              </Text>
              <Button
                secondary
                label={detail === id ? l.hide : l.data}
                onPress={() => setDetail(detail === id ? null : id)}
              />
              {detail === id && (
                <Text selectable style={ui.body}>
                  {JSON.stringify(sample, null, 2)}
                </Text>
              )}
            </View>
          );
        })
      )}
    </View>
  );
}
export default function Logs() {
  const { sessions, active, failed } = useLogs();
  const [open, setOpen] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    void loadLogs().then(() => setLoading(false));
  }, []);
  return (
    <Screen title={l.title}>
      {failed && (
        <Text
          accessibilityRole="alert"
          style={[ui.body, { color: theme.colors.error }]}
        >
          {l.error}
        </Text>
      )}
      {!sessions.length && !failed && (
        <Card>
          <Text style={ui.title}>{loading ? l.loading : l.empty}</Text>
          <Text style={ui.body}>{l.note}</Text>
        </Card>
      )}
      {sessions.map((s) => {
        const label = 'log-' + String(s.number).padStart(4, '0');
        return (
          <Card key={s.id}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: open === s.id }}
              accessibilityLabel={label}
              onPress={() => setOpen(open === s.id ? null : s.id)}
              style={ui.stack}
            >
              <View style={ui.between}>
                <Text style={ui.title}>
                  {label} {open === s.id ? '−' : '+'}
                </Text>
                <Badge
                  muted={s.id !== active}
                  label={
                    s.id === active
                      ? l.live
                      : s.reason
                        ? l[s.reason]
                        : l.unfinished
                  }
                />
              </View>
              <InfoRow label={l.start} value={date(s.start)} />
              <InfoRow
                label={s.end === null ? l.last : l.end}
                value={date(s.end ?? s.last)}
              />
              <InfoRow label={l.count} value={String(s.count)} />
              {s.udpCount ? (
                <InfoRow label={t.stream.count} value={String(s.udpCount)} />
              ) : null}
            </Pressable>
            {open === s.id && (
              <>
                <Text style={ui.body}>{s.endpoint}</Text>
                {s.events?.length ? (
                  <View style={ui.stack}>
                    <Text style={ui.title}>{t.balance.events}</Text>
                    {s.events.map((event, i) => (
                      <View key={i}>
                        <Text
                          style={[
                            ui.body,
                            { color: theme.colors.balance[event.state] },
                          ]}
                        >
                          {t.balance[event.state]} ·{' '}
                          {event.state === 'tilted'
                            ? t.balance.confirmed
                            : t.balance.estimate}
                        </Text>
                        <Text style={ui.label}>
                          {date(event.at)} ·{' '}
                          {event.pitch == null
                            ? t.common.unavailable
                            : formatNumber(event.pitch) + '°'}
                          {event.robotMs != null
                            ? ' · ' + event.robotMs + ' ms'
                            : ''}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}
                {s.udpPages ? <Csv session={s} /> : null}
                <Packets session={s} />
              </>
            )}
          </Card>
        );
      })}
    </Screen>
  );
}
