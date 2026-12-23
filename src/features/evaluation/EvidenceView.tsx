import { useEffect, useState } from 'react';
import { View, Text, Image } from 'react-native';
import { Button, ui } from '../../components/ui/Primitives';
import { strings as t } from '../../i18n';
import type { Report } from './session';
import { readReport } from './history';
import { share } from './share';
export function EvidenceView({ id }: { id: string }) {
  const [data, set] = useState<Report | null>(null),
    [index, move] = useState(0),
    [error, fail] = useState(false);
  const c = t.tests;
  useEffect(() => {
    let active = true;
    readReport(id)
      .then((r) => {
        if (active) set(r);
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [id]);
  if (!data) return <Text style={ui.body}>{error ? c.corrupt : '…'}</Text>;
  const frame = data.frames[index];
  return (
    <>
      {frame ? (
        <>
          <Image
            source={{ uri: frame.uri }}
            resizeMode="contain"
            style={{ width: '100%', height: 210 }}
            accessibilityLabel={t.camera.viewport}
          />
          <Text style={ui.label}>
            {index + 1} / {data.frames.length} · +{Math.round(frame.at)} ms
          </Text>
          <View style={ui.between}>
            <Button
              secondary
              label={c.prev}
              disabled={!index}
              onPress={() => move(index - 1)}
            />
            <Button
              secondary
              label={c.next}
              disabled={index + 1 >= data.frames.length}
              onPress={() => move(index + 1)}
            />
          </View>
        </>
      ) : (
        <Text style={ui.label}>{c.noImages}</Text>
      )}
      <View style={ui.between}>
        {(['pdf', 'csv'] as const).map((format) => (
          <Button
            key={format}
            label={c[format]}
            onPress={() => {
              fail(false);
              void share(data, format).catch(() => fail(true));
            }}
          />
        ))}
      </View>
      {error && <Text style={ui.body}>{c.exportError}</Text>}
    </>
  );
}
