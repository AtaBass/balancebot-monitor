import type { GlovePose } from './GloveModel';
import { Component, type ErrorInfo, useState, useCallback } from 'react';
import { Pressable, PanResponder, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import Svg, { Circle, Rect, Line } from 'react-native-svg';
import SceneCanvas from './SceneCanvas';
import type { RobotVisualizationState } from './contracts';
import { strings as t } from '../../i18n';
import { ui } from '../../components/ui/Primitives';
import { theme as th } from '../../theme/tokens';
function Fallback({ kind = 'robot' }: { kind?: 'robot' | 'glove' }) {
  return (
    <View
      style={styles.fallback}
      accessibilityRole="image"
      accessibilityLabel={
        kind === 'glove' ? t.glove.fallback : t.robot.fallback
      }
    >
      {kind === 'robot' && (
        <Svg width={150} height={180} viewBox="0 0 150 180">
          <Rect
            x={29}
            y={30}
            width={92}
            height={110}
            fill="none"
            stroke="#8d9fae"
            strokeWidth={5}
          />
          <Rect x={30} y={30} width={90} height={30} rx={5} fill="#70ddd0" />
          <Circle cx={29} cy={139} r={20} fill="#526b80" />
          <Circle cx={121} cy={139} r={20} fill="#526b80" />
          <Line
            x1={67}
            y1={44}
            x2={83}
            y2={44}
            stroke="#102a38"
            strokeWidth={4}
          />
          <Line
            x1={75}
            y1={36}
            x2={75}
            y2={52}
            stroke="#102a38"
            strokeWidth={4}
          />
        </Svg>
      )}
      <Text style={ui.body}>{t.robot.fallbackReason}</Text>
      <Text style={ui.label}>{t.robot.schematic}</Text>
    </View>
  );
}
class SceneBoundary extends Component<
  { children: React.ReactNode; onFailure: () => void; kind: 'robot' | 'glove' },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(_error: Error, _info: ErrorInfo) {
    this.props.onFailure();
  }
  render() {
    return this.state.failed ? (
      <Fallback kind={this.props.kind} />
    ) : (
      this.props.children
    );
  }
}
export function RobotVisualization({
  state,
  kind = 'robot',
  caption,
  glovePose,
}: {
  caption?: React.ReactNode;
  glovePose?: GlovePose | undefined;
  state: RobotVisualizationState;
  kind?: 'robot' | 'glove';
}) {
  const [sceneWidth, setSceneWidth] = useState(280);
  const [viewRotation, setViewRotation] = useState(0);
  const [pan] = useState(() => {
    let lastDx = 0;
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) =>
        Math.abs(gesture.dx) > 8 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
      onPanResponderGrant: () => {
        lastDx = 0;
      },
      onPanResponderMove: (_, gesture) => {
        const delta = gesture.dx - lastDx;
        lastDx = gesture.dx;
        setViewRotation((value) => value + delta * 0.008);
      },
    });
  });
  const [failed, setFailed] = useState(false);
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  return (
    <View>
      <View
        style={styles.scene}
        onLayout={({ nativeEvent }) => setSceneWidth(nativeEvent.layout.width)}
        {...(!failed ? pan.panHandlers : {})}
        accessibilityLabel={
          kind === 'glove' ? t.glove.accessible : t.robot.accessible
        }
        testID={`${kind}-viewport`}
      >
        {failed ? (
          <Fallback kind={kind} />
        ) : (
          focused && (
            <SceneBoundary kind={kind} onFailure={() => setFailed(true)}>
              <SceneCanvas
                {...(glovePose ? { glovePose } : {})}
                sceneWidth={sceneWidth}
                kind={kind}
                state={state}
                viewRotation={viewRotation}
              />
            </SceneBoundary>
          )
        )}
      </View>
      {!failed && (
        <View style={ui.row}>
          <View style={{ flex: 1 }}>
            {caption}
            {(kind === 'glove' ? !glovePose : state.tiltAngleDeg === null) && (
              <Text style={ui.label}>
                {kind === 'glove' ? t.glove.waiting : t.robot.waiting}
              </Text>
            )}
          </View>
          {([-1, 1] as const).map((direction) => (
            <Pressable
              key={direction}
              accessibilityRole="button"
              accessibilityLabel={
                direction === 1 ? t[kind].right : t[kind].left
              }
              onPress={() => setViewRotation((v) => v + direction * 0.5)}
              style={({ pressed }) => ({
                width: 44,
                height: 44,
                borderRadius: 22,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: pressed ? th.colors.border : th.colors.surface,
              })}
            >
              <Text style={{ color: th.colors.text, fontSize: 19 }}>
                {direction === 1 ? '→' : '←'}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  scene: {
    height: 230,
    borderRadius: th.radius.card,
    overflow: 'hidden',
    backgroundColor: th.colors.modelPanel,
  },
  fallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: 16,
  },
});
