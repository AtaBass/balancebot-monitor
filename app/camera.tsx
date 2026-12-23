import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Linking,
  Pressable,
  TextInput,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import Preview from '../src/features/tracking/Preview';
import {
  type Track,
  type Point,
  observe,
  lossMs,
  calibrate,
} from '../src/features/tracking/motion';
import { frameSize, type Frame } from '../src/features/tracking/silhouette';
import { createDetector } from '../src/features/tracking/detector';
import Svg, { Polygon, Line, Circle } from 'react-native-svg';
import { useCameraPermissions } from 'expo-camera';
import { useFocusEffect } from 'expo-router';
import { Screen } from '../src/components/layout/Screen';
import {
  Badge,
  Button,
  Card,
  InfoRow,
  ui,
} from '../src/components/ui/Primitives';
import { Icon } from '../src/components/ui/Icon';
import { strings as t, formatNumber } from '../src/i18n';
import { theme as th } from '../src/theme/tokens';

export default function Camera() {
  const wide = useWindowDimensions().width >= 1100;
  const [focused, setFocused] = useState(true);
  const [mountError, setMountError] = useState<string | null>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [track, setTrack] = useState<Track | null>(null);
  const [lost, setLost] = useState(false);
  const [width, setWidth] = useState('');
  const mm = Number(width.replace(',', '.'));
  const valid = Number.isFinite(mm) && mm > 0;
  const onError = useCallback(() => setMountError(t.camera.mountError), []);
  const [viewport, setViewport] = useState({ width: 1, height: 1 });
  const size = frameSize(viewport.width, viewport.height);
  const [target, setTarget] = useState<Point | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [detector] = useState(createDetector);
  const [paused, setPaused] = useState(false);
  const [selectFront, setSelectFront] = useState(false);
  const [missing, setMissing] = useState(false);
  const reset = useCallback(() => {
    detector.clear();
    setSelectFront(false);
    setMissing(false);
    setTrack(null);
    setLost(false);
    setTarget(null);
  }, [detector]);
  const onUnavailable = useCallback(() => {
    reset();
    setUnavailable(true);
  }, [reset]);
  const onFrame = useCallback(
    (image: Frame) => {
      const at = performance.now();
      const pose = detector.detect(image, at, target);
      if (!pose) {
        setMissing(true);
        return;
      }
      setMissing(false);
      setTarget(null);
      setLost(false);
      setTrack((old) => observe(old, pose, at));
    },
    [detector, target],
  );
  useEffect(() => {
    if (!track && !target) return;
    const timer = setTimeout(
      () => {
        reset();
        setLost(true);
      },
      track ? lossMs : 3000,
    );
    return () => clearTimeout(timer);
  }, [target, track, reset]);
  const requestedRef = useRef(false);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      setMountError(null);
      setUnavailable(false);
      return () => {
        setFocused(false);
        reset();
      };
    }, [reset]),
  );

  useEffect(() => {
    if (
      focused &&
      permission &&
      !permission.granted &&
      permission.canAskAgain &&
      !requestedRef.current
    ) {
      requestedRef.current = true;
      void requestPermission();
    }
  }, [focused, permission, requestPermission]);

  const granted = permission?.granted === true;
  const canAskAgain = permission?.canAskAgain !== false;
  const cameraReady = granted && !mountError;

  const current = focused && cameraReady && !missing ? track : null;
  const c = t.camera;
  return (
    <Screen title={t.camera.title}>
      <View
        style={{ flexDirection: wide ? 'row' : 'column', gap: th.spacing.md }}
      >
        <Card style={{ flex: wide ? 2 : undefined }}>
          <View style={ui.between}>
            <Text style={ui.title}>{t.camera.viewport}</Text>
            <Badge
              label={cameraReady ? t.camera.active : t.camera.inactive}
              muted={!cameraReady}
            />
          </View>

          {!permission ? (
            <View style={styles.viewport}>
              <View style={styles.target}>
                <Icon name="camera" size={44} color={th.colors.muted} />
              </View>
              <Text style={ui.body}>{t.camera.checking}</Text>
            </View>
          ) : cameraReady ? (
            <>
              <View
                style={styles.previewFrame}
                onLayout={({ nativeEvent: { layout } }) => {
                  reset();
                  setViewport({ width: layout.width, height: layout.height });
                }}
              >
                {focused && (
                  <Preview
                    width={viewport.width}
                    height={viewport.height}
                    enabled={
                      !paused &&
                      !unavailable &&
                      viewport.width > 1 &&
                      viewport.height > 1
                    }
                    onUnavailable={onUnavailable}
                    onFrame={onFrame}
                    onError={onError}
                  />
                )}
                {!unavailable && !paused && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={selectFront ? c.frontHint : c.select}
                    style={StyleSheet.absoluteFill}
                    onPress={({ nativeEvent: e }) => {
                      const { offsetX, offsetY } = e as typeof e & {
                        offsetX?: number;
                        offsetY?: number;
                      };
                      const x = e.locationX ?? offsetX ?? viewport.width / 2;
                      const y = e.locationY ?? offsetY ?? viewport.height / 2;
                      const point = {
                        x: (x * size.width) / viewport.width,
                        y: (y * size.height) / viewport.height,
                      };
                      if (selectFront) {
                        if (detector.front(point)) setSelectFront(false);
                        return;
                      }
                      reset();
                      setTarget(point);
                    }}
                  />
                )}
                {current && (
                  <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                    <Svg
                      width="100%"
                      height="100%"
                      viewBox={`0 0 ${size.width} ${size.height}`}
                      preserveAspectRatio="none"
                    >
                      <Polygon
                        points={current.pose.points
                          .map((p) => p.x + ',' + p.y)
                          .join(' ')}
                        stroke={th.colors.tracking}
                        strokeWidth={1.5}
                        fill="none"
                      />
                      {current.pose.wheels?.map((wheel, i) => (
                        <Circle
                          key={i}
                          cx={wheel.x}
                          cy={wheel.y}
                          r={4}
                          fill="none"
                          stroke="#FFD64B"
                          strokeWidth={1.5}
                        />
                      ))}
                      {current.pose.headingOffset != null && (
                        <Line
                          x1={current.pose.x}
                          y1={current.pose.y}
                          x2={
                            current.pose.x +
                            Math.sin(
                              current.pose.angle + current.pose.headingOffset,
                            ) *
                              current.pose.size *
                              0.7
                          }
                          y2={
                            current.pose.y -
                            Math.cos(
                              current.pose.angle + current.pose.headingOffset,
                            ) *
                              current.pose.size *
                              0.7
                          }
                          stroke="#FFD64B"
                          strokeWidth={2}
                        />
                      )}
                    </Svg>
                  </View>
                )}
              </View>
              <Text style={ui.body}>
                {unavailable
                  ? c.unavailable
                  : paused
                    ? c.paused
                    : selectFront
                      ? c.frontHint
                      : current
                        ? c.following
                        : lost || track
                          ? c.retry
                          : target
                            ? c.searching
                            : c.trackingPending}
              </Text>
              {current &&
                current.pose.headingOffset == null &&
                !selectFront &&
                current.pose.axisReliable && (
                  <Text style={ui.label}>{c.frontUnknown}</Text>
                )}
              {!unavailable && (
                <View style={ui.between}>
                  <Button
                    secondary
                    label={paused ? c.resume : c.stop}
                    onPress={() => {
                      reset();
                      setPaused(!paused);
                    }}
                  />
                  {(selectFront || current?.pose.axisReliable) && (
                    <Button
                      secondary
                      label={selectFront ? c.cancel : c.setFront}
                      onPress={() => setSelectFront(!selectFront)}
                    />
                  )}
                </View>
              )}
            </>
          ) : granted && mountError ? (
            <View style={styles.viewport}>
              <View style={styles.target}>
                <Icon name="camera" size={44} color={th.colors.error} />
              </View>
              <Text
                accessibilityRole="alert"
                style={[
                  ui.body,
                  { textAlign: 'center', color: th.colors.error },
                ]}
              >
                {mountError}
              </Text>
            </View>
          ) : (
            <View style={styles.viewport}>
              <View style={styles.target}>
                <Icon name="camera" size={44} color={th.colors.accent} />
              </View>
              <Text style={ui.title}>{t.camera.permissionRequired}</Text>
              <Text style={[ui.body, { textAlign: 'center', maxWidth: 360 }]}>
                {canAskAgain
                  ? t.camera.permissionBody
                  : t.camera.deniedPermanent}
              </Text>
              {canAskAgain ? (
                <Button
                  label={t.camera.requestPermission}
                  onPress={() => void requestPermission()}
                />
              ) : (
                <Button
                  secondary
                  label={t.camera.openSettings}
                  onPress={() => void Linking.openSettings()}
                />
              )}
            </View>
          )}
        </Card>

        <View style={{ flex: wide ? 1 : undefined, gap: th.spacing.md }}>
          <Card>
            <Text style={ui.title}>{t.camera.tracking}</Text>
            <Badge
              label={
                unavailable
                  ? c.inactiveTracking
                  : paused
                    ? c.paused
                    : current
                      ? c.found
                      : lost || track
                        ? c.lost
                        : cameraReady
                          ? c.searching
                          : c.waiting
              }
              muted={!current}
            />
            <InfoRow
              label={t.monitor.motion}
              value={c.motions[current?.motion ?? 'unknown']}
            />
            <InfoRow
              label={c.calibration}
              value={current?.scale ? c.scaled : c.uncalibrated}
            />
            {current?.pose.axisReliable && (
              <InfoRow
                label={c.turn}
                value={formatNumber((-current.turn * 180) / Math.PI || 0) + '°'}
              />
            )}
            {current && current.scale !== null && (
              <>
                <InfoRow
                  label={c.distance}
                  value={formatNumber(current.distance / 10) + ' cm'}
                />
                <InfoRow
                  label={c.offset}
                  value={
                    formatNumber(
                      (Math.hypot(
                        current.pose.x - current.origin.x,
                        current.pose.y - current.origin.y,
                      ) *
                        current.scale) /
                        10,
                    ) + ' cm'
                  }
                />
              </>
            )}
          </Card>
          <Card>
            <Text style={ui.title}>{c.calibration}</Text>
            <Text style={ui.body}>{c.align}</Text>
            <Text style={ui.label}>{c.size}</Text>
            <TextInput
              accessibilityLabel={c.size}
              value={width}
              keyboardType="decimal-pad"
              editable={!current?.scale}
              onChangeText={setWidth}
              style={{
                color: th.colors.text,
                padding: 14,
                backgroundColor: th.colors.background,
                borderRadius: 10,
              }}
            />
            {width.length > 0 && !valid && (
              <Text style={ui.body}>{c.invalid}</Text>
            )}
            <Button
              label={current?.scale ? c.reset : c.calibrate}
              disabled={!current || !valid}
              onPress={() => {
                if (current)
                  setTrack(
                    current.scale
                      ? observe(null, current.pose, current.at)
                      : calibrate(current, mm),
                  );
              }}
            />
            <Text style={ui.label}>{c.notice}</Text>
          </Card>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  viewport: {
    minHeight: 360,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
    backgroundColor: th.colors.background,
    borderRadius: th.radius.sm,
    padding: 24,
  },
  previewFrame: {
    minHeight: 360,
    height: 360,
    borderRadius: th.radius.sm,
    overflow: 'hidden',
    backgroundColor: th.colors.background,
  },
  camera: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  target: {
    width: 100,
    height: 100,
    alignItems: 'center',
    justifyContent: 'center',
    borderColor: th.colors.border,
    borderWidth: 1,
    borderRadius: 24,
  },
});
