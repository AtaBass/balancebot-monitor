import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Linking,
  type ScrollView,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import Preview from './Preview';
import { type Track, type Point, observe, lossMs, type Pose } from './motion';
import { frameSize, type Frame } from './silhouette';
import { createDetector } from './detector';
import { CameraOverlay } from './CameraOverlay';
import { CalibrationPanel, blank } from './CalibrationPanel';
import { measure, type Journey, type Ground } from './ground';
import { useCameraPermissions } from 'expo-camera';
import { useFocusEffect } from 'expo-router';
import { Screen } from '../../components/layout/Screen';
import {
  Badge,
  Button,
  Card,
  InfoRow,
  ui,
} from '../../components/ui/Primitives';
import { Icon } from '../../components/ui/Icon';
import { strings as t, formatNumber } from '../../i18n';
import { theme as th } from '../../theme/tokens';

import {
  overlaps,
  parcelState,
  parcelTemplate,
  type Course,
  type Marker,
  type Template,
  type Parcel,
} from '../evaluation/course';
import type { Snapshot } from '../evaluation/session';
import { Trial } from '../evaluation/Trial';
import type { EvaluationTask } from '../../models/evaluation';
type Props =
  | { task: EvaluationTask; onClose: () => void }
  | { task?: never; onClose?: never };
export function CameraWorkspace({ task, onClose }: Props) {
  const [running, setRunning] = useState(false);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const wide = useWindowDimensions().width >= 1100;
  const [focused, setFocused] = useState(true);
  const [mountError, setMountError] = useState<string | null>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [track, setTrack] = useState<Track | null>(null);
  const [lost, setLost] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(blank);
  const [plane, setPlane] = useState<Ground | null>(null);
  const [journey, setJourney] = useState<Journey | null>(null);
  const [course, setCourse] = useState<Course>({});
  const [marker, setMarker] = useState<Marker | null>(null),
    [first, setFirst] = useState<Point | null>(null);
  const [invalid, setInvalid] = useState(false);
  const [template, setTemplate] = useState<Template | null>(null),
    [parcel, setParcel] = useState<Parcel>('unselected');
  const latest = useRef<{ image: Frame; pose: Pose } | null>(null);
  const frames = useRef<Snapshot[]>([]);
  const interval = useRef(250);
  const clearMarks = useCallback(() => {
    setMarker(null);
    setFirst(null);
    setTemplate(null);
    setParcel('unselected');
    setCourse({});
    setInvalid(false);
  }, []);
  function select(point: Point, kind: Marker) {
    setInvalid(false);
    if (!first) {
      setFirst(point);
      return;
    }
    const area = { a: first, b: point };
    setFirst(null);
    const other = kind === 'dock' ? course.target : course.dock;
    if (
      Math.abs(first.x - point.x) < 5 ||
      Math.abs(first.y - point.y) < 5 ||
      (kind !== 'parcel' && other && overlaps(area, other))
    ) {
      setInvalid(true);
      return;
    }
    if (kind === 'parcel') {
      const frame = latest.current;
      const pattern =
        frame && current && parcelTemplate(frame.image, frame.pose, area);
      if (!pattern) {
        setInvalid(true);
        return;
      }
      setTemplate(pattern);
      setParcel('visible');
    }
    setCourse({ ...course, [kind]: area });
    setMarker(null);
  }
  const clearPlane = useCallback(() => {
    clearMarks();
    setPlane(null);
    setDraft(blank);
    setJourney(null);
  }, [clearMarks, setPlane, setDraft, setJourney]);
  const onError = useCallback(() => setMountError(t.camera.mountError), []);
  const [viewport, setViewport] = useState({ width: 1, height: 1 });
  const size = frameSize(viewport.width, viewport.height);
  const [target, setTarget] = useState<Point | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [detector] = useState(createDetector);
  const [paused, setPaused] = useState(false);
  const [selectFront, setSelectFront] = useState(false);
  const [missing, setMissing] = useState(false);
  const toggleRun = useCallback(
    (active: boolean) => {
      setRunning(active);
      if (active) {
        frames.current = [];
        interval.current = 250;
        setJourney((old) =>
          old
            ? {
                ...old,
                origin: old.last.world,
                anchor: old.last,
                distance: 0,
                offset: 0,
                speed: 0,
                seconds: 0,
                turn: 0,
                path: [old.last.image],
              }
            : null,
        );
        setSelectFront(false);
        scrollRef.current?.scrollTo({ y: 0, animated: false });
      }
    },
    [setJourney, setSelectFront],
  );
  const reset = useCallback(() => {
    detector.clear();
    setJourney(null);
    setSelectFront(false);
    setMissing(false);
    setTrack(null);
    setLost(false);
    setTarget(null);
  }, [detector, setJourney, setSelectFront, setTarget]);
  const onUnavailable = useCallback(() => {
    reset();
    setUnavailable(true);
  }, [reset]);
  const onFrame = useCallback(
    (image: Frame) => {
      const at = performance.now();
      if (
        image.jpeg &&
        at - (frames.current.at(-1)?.at ?? -Infinity) >= interval.current - 15
      ) {
        if (frames.current.length >= 120) {
          frames.current = frames.current.filter((_, i) => i % 2 === 0);
          interval.current *= 2;
        }
        frames.current.push({ at, uri: image.jpeg });
      }
      const pose = detector.detect(image, at, target);
      if (!pose) {
        setMissing(true);
        setJourney(null);
        return;
      }
      latest.current = { image, pose };
      setParcel(parcelState(image, pose, template));
      setMissing(false);
      setTarget(null);
      setLost(false);
      if (plane) setJourney((old) => measure(plane, pose, at, old));
      setTrack((old) => observe(old, pose, at));
    },
    [template, detector, target, plane, setJourney, setTarget],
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
        clearPlane();
        reset();
      };
    }, [reset, clearPlane]),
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
  const nextCorner = c.corners[draft.corners.length] ?? c.verify;
  function switchTab(calibration: boolean) {
    if (editing === calibration) return;
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    setFirst(null);
    setMarker(null);
    setEditing(calibration);
    reset();
    if (calibration)
      setDraft(
        plane
          ? {
              corners: plane.corners,
              width: String(plane.width),
              length: String(plane.length),
            }
          : blank,
      );
  }

  return (
    <Screen title={task ? t.tests.title : t.camera.title} scrollRef={scrollRef}>
      {task && (
        <Trial
          plane={plane}
          task={task}
          onClose={onClose}
          current={current}
          journey={journey}
          editing={editing || !!marker || selectFront}
          course={course}
          parcel={parcel}
          frames={frames}
          onRunning={toggleRun}
        />
      )}
      {!running && (
        <View
          style={{
            alignSelf: 'flex-start',
            flexDirection: 'row',
            padding: 3,
            backgroundColor: th.colors.elevated,
            borderRadius: th.radius.pill,
          }}
        >
          {[false, true].map((tab) => (
            <Pressable
              key={String(tab)}
              accessibilityRole="tab"
              accessibilityState={{ selected: editing === tab }}
              onPress={() => switchTab(tab)}
              style={{
                paddingHorizontal: 18,
                minHeight: 44,
                justifyContent: 'center',
                backgroundColor:
                  editing === tab ? th.colors.accent : 'transparent',
                borderRadius: th.radius.pill,
              }}
            >
              <Text
                style={{
                  color: editing === tab ? th.colors.onAccent : th.colors.text,
                  fontWeight: '500',
                }}
              >
                {tab ? c.calibration : c.followTab}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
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
              {task && !editing && !paused && !unavailable && (
                <>
                  {!running && (
                    <>
                      <View style={ui.between}>
                        {(['parcel', 'target', 'dock'] as const)
                          .filter(
                            (k) =>
                              k === 'parcel' ||
                              task === 'integrated-task' ||
                              (k === 'dock' && task === 'charging'),
                          )
                          .map((k) => (
                            <Button
                              key={k}
                              secondary={marker !== k}
                              label={t.tests.mark[k] + (course[k] ? ' ✓' : '')}
                              onPress={() => {
                                setSelectFront(false);
                                setInvalid(false);
                                setFirst(null);
                                setMarker(marker === k ? null : k);
                              }}
                            />
                          ))}
                        <Button
                          secondary
                          label={marker ? c.cancel : t.tests.clear}
                          onPress={() => {
                            if (marker) {
                              setFirst(null);
                              setInvalid(false);
                              setMarker(null);
                            } else clearMarks();
                          }}
                        />
                      </View>
                      {marker && (
                        <Text style={ui.body}>
                          {first ? t.tests.second : t.tests.first}
                        </Text>
                      )}
                      {invalid && (
                        <Text style={ui.body}>{t.tests.invalid}</Text>
                      )}
                    </>
                  )}
                  <Text style={ui.label}>
                    {current ? t.tests.parcel[parcel] : c.waiting}
                  </Text>
                </>
              )}
              <View
                style={styles.previewFrame}
                onLayout={({ nativeEvent: { layout } }) => {
                  if (
                    layout.width === viewport.width &&
                    layout.height === viewport.height
                  )
                    return;
                  reset();
                  clearPlane();
                  setViewport({ width: layout.width, height: layout.height });
                }}
              >
                {focused && (
                  <Preview
                    recording={running}
                    width={viewport.width}
                    height={viewport.height}
                    enabled={
                      !editing &&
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
                {!running && (editing || (!unavailable && !paused)) && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      editing
                        ? nextCorner
                        : selectFront
                          ? c.frontHint
                          : c.select
                    }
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
                      if (editing) {
                        setDraft((old) =>
                          old.corners.length < 4
                            ? { ...old, corners: [...old.corners, point] }
                            : old,
                        );
                        return;
                      }
                      if (marker) {
                        select(point, marker);
                        return;
                      }
                      if (selectFront) {
                        if (detector.front(point)) setSelectFront(false);
                        return;
                      }
                      reset();
                      setTarget(point);
                    }}
                  />
                )}
                <CameraOverlay
                  course={editing ? {} : course}
                  first={first}
                  size={size}
                  pose={editing ? null : (current?.pose ?? null)}
                  corners={editing ? draft.corners : []}
                  route={journey?.path ?? []}
                />
              </View>
              {editing ? (
                <View style={ui.between}>
                  <Text accessibilityLiveRegion="polite" style={ui.title}>
                    {nextCorner}
                  </Text>
                  <Button
                    label={c.undo}
                    secondary
                    disabled={draft.corners.length === 0}
                    onPress={() =>
                      setDraft((old) => ({
                        ...old,
                        corners: old.corners.slice(0, -1),
                      }))
                    }
                  />
                </View>
              ) : (
                <>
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
                  {!running && !unavailable && (
                    <View style={ui.between}>
                      <Button
                        secondary
                        label={paused ? c.resume : c.stop}
                        onPress={() => {
                          reset();
                          setPaused(!paused);
                        }}
                      />
                      {!marker &&
                        (selectFront || current?.pose.axisReliable) && (
                          <Button
                            secondary
                            label={selectFront ? c.cancel : c.setFront}
                            onPress={() => setSelectFront(!selectFront)}
                          />
                        )}
                    </View>
                  )}
                </>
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
          {editing ? (
            <CalibrationPanel
              draft={draft}
              update={setDraft}
              clear={clearPlane}
              ready={cameraReady && !unavailable}
              active={!!plane}
              apply={(ground) => {
                Keyboard.dismiss();
                scrollRef.current?.scrollTo({ y: 0, animated: false });
                setPlane(ground);
                reset();
                setPaused(false);
                setEditing(false);
              }}
            />
          ) : (
            <>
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
                  value={plane ? c.calibrated : c.uncalibrated}
                />
                {current?.pose.axisReliable && (
                  <InfoRow
                    label={c.turn}
                    value={
                      formatNumber((-current.turn * 180) / Math.PI || 0) + '°'
                    }
                  />
                )}
                {current && (
                  <InfoRow
                    label={c.reliability}
                    value={c.evidence[current.pose.wheels?.length ?? 0]!}
                  />
                )}
              </Card>
              <Card>
                <Text style={ui.title}>{c.estimate}</Text>
                {!plane ? (
                  <>
                    <Text style={ui.body}>{c.needPlane}</Text>
                    <Button
                      disabled={running}
                      label={c.calibration}
                      onPress={() => switchTab(true)}
                      icon="arrow"
                    />
                  </>
                ) : (
                  <>
                    {journey && current ? (
                      <>
                        <InfoRow
                          label={c.distance}
                          value={formatNumber(journey.distance) + ' cm'}
                        />
                        <InfoRow
                          label={c.offset}
                          value={formatNumber(journey.offset) + ' cm'}
                        />
                        <InfoRow
                          label={c.speed}
                          value={formatNumber(journey.speed) + ' cm/s'}
                        />
                        <InfoRow
                          label={c.duration}
                          value={formatNumber(journey.seconds) + ' s'}
                        />
                        <InfoRow
                          label={c.floorTurn}
                          value={formatNumber(journey.turn) + '°'}
                        />
                        <Button
                          disabled={running}
                          label={c.reset}
                          secondary
                          onPress={() => setJourney(null)}
                        />
                      </>
                    ) : (
                      <Text style={ui.body}>{c.needWheels}</Text>
                    )}
                    <Text style={ui.label}>{c.limitGround}</Text>
                    <Text style={ui.label}>{c.fixCamera}</Text>
                  </>
                )}
              </Card>
            </>
          )}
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
