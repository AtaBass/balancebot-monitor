import { useMemo, useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import {
  Button,
  Card,
  InfoRow,
  ui,
  Badge,
} from '../../components/ui/Primitives';
import { strings as t, formatNumber } from '../../i18n';
import { monitorStore, useDashboardData } from '../monitoring/useDashboardData';
import type { EvaluationTask } from '../../models/evaluation';
import type { Track } from '../tracking/motion';
import { lossMs } from '../tracking/motion';
import type { Journey, Ground } from '../tracking/ground';
import {
  observePacket,
  begin,
  finish,
  record,
  type Session,
  type Direction,
  type Report,
  type Snapshot,
} from './session';
import { saveReport, useReports } from './history';

import { inside, type Course, type Parcel } from './course';
import { outcome } from './output';
const c = t.tests;
export function Trial({
  plane,
  course,
  parcel,
  frames,
  task,
  current,
  journey,
  editing,
  onClose,
  onRunning,
}: {
  plane: Ground | null;
  course: Course;
  parcel: Parcel;
  frames: React.RefObject<Snapshot[]>;
  task: EvaluationTask;
  current: Track | null;
  journey: Journey | null;
  editing: boolean;
  onClose: () => void;
  onRunning: (active: boolean) => void;
}) {
  const { telemetry, simulation, chargingLabel } = useDashboardData();
  const [direction, setDirection] = useState<Direction>('moving-forward');
  const [elapsed, setElapsed] = useState<number | null>(null);
  const [result, setResult] = useState<Report | null>(null);
  const [gap, setGap] = useState(false);
  const session = useRef<Session | null>(null);
  const error = useReports((s) => s.error),
    pending = useReports((s) => s.pending);
  const running = elapsed !== null;
  const guidance = task === 'robot-guidance';
  const pitch = telemetry?.status?.measuredPitch ?? telemetry?.tiltAngleDeg;
  const [a, b] = current?.pose.wheels ?? [];
  const zones = useMemo(() => {
    const foot =
      a?.bottom != null && b?.bottom != null
        ? { x: (a.x + b.x) / 2, y: (a.bottom + b.bottom) / 2 }
        : null;
    return {
      parcel,
      foot,
      inDock: foot && course.dock ? inside(foot, course.dock) : null,
      inTarget: foot && course.target ? inside(foot, course.target) : null,
    };
  }, [a, b, parcel, course]);
  const { foot } = zones;
  const needsDock = task === 'charging' || task === 'integrated-task';
  const blocker =
    pitch == null
      ? c.needRobot
      : !current || editing || (!running && current.motion === 'unknown')
        ? c.needCamera
        : guidance && (!journey || current.pose.headingOffset == null)
          ? c.needGround
          : needsDock &&
              (!course.dock ||
                (!running && (zones.inDock || zones.inTarget)) ||
                !foot ||
                (task === 'integrated-task' && !course.target))
            ? c.needDock
            : null;
  const end = useCallback(
    (aborted: boolean) => {
      const run = session.current;
      if (!run) return;
      session.current = null;
      const report = finish(run, performance.now(), aborted, frames.current);
      void saveReport(report);
      setResult(report);
      setElapsed(null);
      onRunning(false);
    },
    [onRunning, frames],
  );
  useFocusEffect(useCallback(() => () => end(true), [end]));
  useEffect(() => {
    if (!running) return;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') end(true);
    });
    const unsubscribe = monitorStore.subscribe((state) => {
      const run = session.current;
      if (!run) return;
      if (
        state.connection !== 'connected' ||
        state.freshness !== 'fresh' ||
        state.latestTelemetry?.source !== run.source
      )
        run.gap = true;
      else observePacket(run, state.latestTelemetry);
    });
    const timer = setInterval(() => {
      const run = session.current;
      if (!run) return;
      const time = performance.now() - run.start;
      setElapsed(time);
      if (run.gap) setGap(true);
      if (run.task === 'static-balance' && time >= 30000) end(false);
    }, 100);
    return () => {
      clearInterval(timer);
      sub.remove();
      unsubscribe();
    };
  }, [running, end]);
  useEffect(() => {
    const run = session.current;
    if (!run) return;
    if (!current || blocker) {
      run.gap = true;
      return;
    }
    if (current.at < run.start || current.at === run.observations.at(-1)?.at)
      return;
    const state = monitorStore.getState();
    record(
      run,
      {
        ...zones,
        at: current.at,
        motion: current.motion,
        x: current.pose.x,
        y: current.pose.y,
        distanceCm: journey?.distance ?? null,
        turnDeg: journey?.turn ?? null,
      },
      state.freshness === 'fresh' && state.connection === 'connected'
        ? state.latestTelemetry
        : null,
    );
  }, [current, journey, blocker, zones]);
  function start() {
    const state = monitorStore.getState(),
      now = performance.now();
    if (
      blocker ||
      !current ||
      now - current.at > lossMs ||
      !state.latestTelemetry ||
      session.current
    )
      return;
    const run = begin(task, direction, state.latestTelemetry.source, now);
    run.fell = state.latestTelemetry.data.status?.tilted === true;
    run.course = course;
    if (plane)
      run.calibration = {
        width: plane.width,
        length: plane.length,
        corners: plane.corners,
      };
    record(
      run,
      {
        ...zones,
        at: now,
        motion: current.motion,
        x: current.pose.x,
        y: current.pose.y,
        distanceCm: journey ? 0 : null,
        turnDeg: journey ? 0 : null,
      },
      state.latestTelemetry,
    );
    session.current = run;
    setGap(false);
    setResult(null);
    setElapsed(0);
    onRunning(true);
  }
  return (
    <Card>
      <View style={ui.between}>
        <Text style={ui.title}>{c.tasks[task].title}</Text>
        {running ? (
          <Badge label={c.running} />
        ) : (
          <Button secondary label={t.common.close} onPress={onClose} />
        )}
      </View>
      {!running && <Text style={ui.body}>{c.tasks[task].detail}</Text>}
      {guidance && (
        <View style={ui.between}>
          {(['moving-forward', 'moving-backward'] as const).map((d) => (
            <Button
              key={d}
              label={t.camera.motions[d]}
              disabled={running}
              secondary={direction !== d}
              onPress={() => setDirection(d)}
            />
          ))}
        </View>
      )}
      <View style={ui.between}>
        <Badge
          muted={!simulation}
          label={
            simulation
              ? t.common.simulation
              : telemetry
                ? c.wifi
                : t.connection.disconnected
          }
        />
        <Text style={ui.body}>
          {t.monitor.tilt} · {pitch == null ? '—' : formatNumber(pitch) + '°'}
        </Text>
        <Text style={ui.body}>
          {t.monitor.charging} · {chargingLabel}
        </Text>
      </View>
      {running ? (
        <>
          <InfoRow
            label={c.elapsed}
            value={formatNumber(elapsed / 1000) + ' s'}
          />
          {gap && (
            <Text accessibilityRole="alert" style={ui.body}>
              {c.gap}
            </Text>
          )}
          <Button label={c.end} onPress={() => end(false)} />
        </>
      ) : (
        <>
          {result && (
            <>
              <Text style={ui.title}>{outcome(result)}</Text>
              <Text style={ui.body}>{c.reasons[result.reason]}</Text>
              <Text style={ui.label}>
                {error ? c.saveError : pending ? c.saving : c.saved}
              </Text>
            </>
          )}
          {blocker && <Text style={ui.body}>{blocker}</Text>}
          {(task === 'charging' || task === 'integrated-task') &&
            telemetry?.charging == null && (
              <Text style={ui.body}>{c.needCharge}</Text>
            )}
          <Text style={ui.label}>{c.timing}</Text>
          <Button label={c.start} onPress={start} disabled={!!blocker} />
        </>
      )}
    </Card>
  );
}
