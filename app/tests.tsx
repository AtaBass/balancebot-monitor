import { useState } from 'react';
import { rehearse } from '../src/features/evaluation/rehearsal';
import { outcome } from '../src/features/evaluation/output';
import { Text, View, useWindowDimensions } from 'react-native';
import { Screen } from '../src/components/layout/Screen';
import { CameraWorkspace } from '../src/features/tracking/CameraWorkspace';
import { Button, Card, ui } from '../src/components/ui/Primitives';
import { Icon, type IconName } from '../src/components/ui/Icon';
import { strings as t } from '../src/i18n';
import { theme as th } from '../src/theme/tokens';
import { usePresentationStore } from '../src/stores/presentationStore';
import type { EvaluationTask } from '../src/models/evaluation';
const tasks: readonly [EvaluationTask, IconName][] = [
  ['static-balance', 'angle'],
  ['robot-guidance', 'motion'],
  ['charging', 'charge'],
  ['integrated-task', 'robot'],
];
export default function Tests() {
  const [practice, setPractice] = useState<ReturnType<typeof rehearse>[]>([]);
  const width = useWindowDimensions().width;
  const selected = usePresentationStore((s) => s.selectedTask);
  const select = usePresentationStore((s) => s.selectTask);
  if (selected)
    return <CameraWorkspace task={selected} onClose={() => select(null)} />;
  return (
    <Screen title={t.tests.title}>
      <View style={ui.between}>
        <Text style={ui.label}>{t.tests.count}</Text>
        <Text style={ui.label}>{t.tests.setup}</Text>
      </View>
      <View
        style={{ flexDirection: 'row', flexWrap: 'wrap', gap: th.spacing.md }}
      >
        {tasks.map(([key, icon], index) => (
          <Card
            key={key}
            style={{
              flexBasis: width >= 800 ? '47%' : '100%',
              flexGrow: 1,
              minWidth: 0,
            }}
          >
            <View style={ui.between}>
              <Icon name={icon} size={24} color={th.colors.accent} />
              <Text style={ui.label}>0{index + 1}</Text>
            </View>
            <Text style={ui.title}>{t.tests.tasks[key].title}</Text>
            <Text style={ui.body}>{t.tests.tasks[key].description}</Text>
            <Button
              secondary
              label={t.common.details}
              accessibilityLabel={`${t.tests.tasks[key].title} · ${t.common.details}`}
              onPress={() => select(key)}
              icon="arrow"
            />
          </Card>
        ))}
      </View>
      <Card>
        <Text style={ui.title}>
          {t.tests.rehearse} · {t.common.simulation}
        </Text>
        <Text style={ui.body}>{t.tests.rehearsalHint}</Text>
        <View style={ui.between}>
          {[false, true].map((fault) => (
            <Button
              key={String(fault)}
              secondary
              label={fault ? t.tests.fault : t.tests.normal}
              onPress={() =>
                setPractice(tasks.map(([task]) => rehearse(task, fault)))
              }
            />
          ))}
        </View>
        {practice.map((r) => (
          <View key={r.task}>
            <Text style={ui.body}>
              {t.tests.tasks[r.task].title} · {outcome(r)}
            </Text>
            <Text style={ui.label}>{t.tests.reasons[r.reason]}</Text>
          </View>
        ))}
      </Card>
    </Screen>
  );
}
