import { Text, TextInput, View } from 'react-native';
import { Button, Card, ui } from '../../components/ui/Primitives';
import { strings as t } from '../../i18n';
import { theme } from '../../theme/tokens';
import { groundPlane, type Ground } from './ground';
import type { Point } from './motion';
export type Draft = { corners: Point[]; width: string; length: string };
export const blank: Draft = { corners: [], width: '', length: '' };
const number = (s: string) =>
  /^\d+([,.]\d+)?$/.test(s.trim()) ? Number(s.replace(',', '.')) : NaN;
export function CalibrationPanel({
  draft,
  update,
  apply,
  clear,
  ready,
  active,
}: {
  draft: Draft;
  update: (d: Draft) => void;
  apply: (g: Ground) => void;
  clear: () => void;
  ready: boolean;
  active: boolean;
}) {
  const c = t.camera;
  const { corners, width, length } = draft;
  const w = number(width),
    l = number(length);
  const valid = [w, l].every((n) => Number.isFinite(n) && n > 0);
  const ground = groundPlane(corners, w, l);
  return (
    <Card>
      <Text style={ui.title}>
        {c.floor} · {corners.length}/4
      </Text>
      <Text style={ui.body}>{c.guide}</Text>
      {(['width', 'length'] as const).map((field) => {
        const label = field === 'width' ? c.fieldWidth : c.fieldLength;
        return (
          <View key={field} style={{ gap: 5 }}>
            <Text style={ui.label}>{label}</Text>
            <TextInput
              accessibilityLabel={label}
              keyboardType="decimal-pad"
              value={draft[field]}
              onChangeText={(v) => update({ ...draft, [field]: v })}
              style={{
                padding: 12,
                color: theme.colors.text,
                backgroundColor: theme.colors.background,
                borderRadius: theme.radius.sm,
              }}
            />
          </View>
        );
      })}
      {width && length && !valid ? (
        <Text style={{ color: theme.colors.error }}>{c.invalidDimensions}</Text>
      ) : null}
      {valid && corners.length === 4 && !ground && (
        <Text style={{ color: theme.colors.error }}>{c.incorrect}</Text>
      )}
      <Button
        label={c.finish}
        disabled={!ground || !ready}
        onPress={() => {
          if (ground) apply(ground);
        }}
      />
      <Button
        label={c.clearPlane}
        secondary
        disabled={!active && !corners.length && !width && !length}
        onPress={clear}
      />
      <Text style={ui.body}>{c.fixCamera}</Text>
    </Card>
  );
}
