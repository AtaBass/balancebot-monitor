import type { EvaluationTask } from '../../models/evaluation';
import type { MotionState } from '../../models/tracking';
import type { TelemetrySample, RobotTelemetry } from '../../models/telemetry';
import { INTERRUPTION_THRESHOLD_MS } from '../../models/telemetry';
import { lossMs } from '../tracking/motion';

import type { Course, Parcel } from './course';
import type { Point } from '../tracking/motion';
export type Snapshot = { at: number; uri: string };
export type Direction = 'moving-forward' | 'moving-backward';
export type Observation = {
  at: number;
  motion: MotionState;
  parcel?: Parcel;
  foot?: Point | null;
  inDock?: boolean | null;
  inTarget?: boolean | null;
  x: number;
  y: number;
  distanceCm: number | null;
  turnDeg: number | null;
};
export type Evidence = Observation & {
  battery: number | null;
  checks: RobotTelemetry['checks'] | null;
  packetAt: number | null;
  pitch: number | null;
  charging: boolean | null;
  tilted: boolean | null;
};
export type Session = {
  violations?: {
    at: number;
    reason: 'dropped' | 'contact' | 'assisted' | 'fallen';
  }[];
  calibration?: { corners: Point[]; width: number; length: number };
  course?: Course;
  task: EvaluationTask;
  direction: Direction;
  startedAt: number;
  start: number;
  source: TelemetrySample['source'];
  observations: Evidence[];
  gap: boolean;
  fell: boolean;
};
export function begin(
  task: EvaluationTask,
  direction: Direction,
  source: Session['source'],
  start: number,
): Session {
  return {
    task,
    direction,
    source,
    startedAt: Date.now(),
    start,
    observations: [],
    gap: false,
    fell: false,
  };
}
// A brief violation between two image frames must still be retained.
export function observePacket(run: Session, packet: TelemetrySample) {
  if (packet.source !== run.source) {
    run.gap = true;
    return;
  }
  const { checks, status } = packet.data;
  const violations = (run.violations ??= []);
  const at = Math.max(0, packet.receivedAtMs - run.start);
  for (const [reason, flag] of [
    ['fallen', status?.tilted],
    ['dropped', checks?.boxDropped],
    ['contact', checks?.floorContact],
    ['assisted', checks?.assisted],
  ] as const) {
    if (flag && !violations.some((v) => v.reason === reason))
      violations.push({ at, reason });
  }
  if (status?.tilted) run.fell = true;
}
export function record(
  run: Session,
  frame: Observation,
  packet: TelemetrySample | null,
) {
  const prev = run.observations.at(-1);
  if (frame.at < run.start || (prev && frame.at <= prev.at)) return;
  const valid =
    packet &&
    packet.source === run.source &&
    Math.abs(frame.at - packet.receivedAtMs) <= INTERRUPTION_THRESHOLD_MS
      ? packet
      : null;
  const data = valid?.data;
  const pitch = data?.status?.measuredPitch ?? data?.tiltAngleDeg ?? null;
  if (pitch == null || frame.at - (prev?.at ?? run.start) > lossMs)
    run.gap = true;
  if (valid) observePacket(run, valid);
  run.observations.push({
    ...frame,
    battery: data?.batteryLevelPercent ?? null,
    checks: data?.checks ?? null,
    packetAt: valid?.receivedAtMs ?? null,
    pitch,
    charging: data?.charging ?? null,
    tilted: data?.status?.tilted ?? null,
  });
}

// Never restart the five-second deadline on a later approach.
export function stages(rows: Evidence[], integrated: boolean) {
  let wait: number | null = null,
    targetAt: number | null = null,
    dockAt: number | null = null,
    chargeAt: number | null = null;
  let outside = false,
    approach = false,
    left = false,
    started = false,
    wearable = false,
    autonomous = true,
    approachMotion = false,
    confirmed = false,
    late = false;
  for (const r of rows) {
    const moving = ['moving', 'moving-forward', 'moving-backward'].includes(
      r.motion,
    );
    if (integrated && targetAt === null) {
      if (r.inTarget === false) outside = true;
      if (outside && moving) {
        started = true;
        if (r.checks?.wearable === true) wearable = true;
      }
      if (started && r.inTarget && r.motion === 'stationary') {
        wait ??= r.at;
        if (r.at - wait >= 5000) targetAt = r.at;
      } else wait = null;
      continue;
    }
    if (r.inDock === false) approach = true;
    if (approach && moving && dockAt === null) approachMotion = true;
    if (approach && moving && dockAt === null && r.checks?.autonomous !== true)
      autonomous = false;
    if (
      dockAt === null &&
      approach &&
      r.inDock &&
      r.motion === 'stationary' &&
      r.checks?.docked !== false
    ) {
      dockAt = r.at;
      confirmed = r.checks?.docked === true;
    }
    if (dockAt === null || chargeAt !== null) continue;
    if (!r.inDock || r.checks?.docked === false) left = true;
    if (left || r.packetAt === null || r.packetAt < dockAt) continue;
    if (r.charging === false && r.packetAt - dockAt >= 5000) late = true;
    if (r.charging === true) chargeAt = r.packetAt;
  }
  return {
    targetAt,
    dockAt,
    chargeAt,
    late,
    confirmed,
    autonomous: autonomous && approachMotion,
    wearable,
  };
}
export function finish(
  run: Session,
  now: number,
  aborted = false,
  frames: Snapshot[] = [],
) {
  const rows = run.observations,
    last = rows.at(-1);
  const durationMs = Math.max(0, now - run.start);
  const gap = run.gap || !last || now - last.at > lossMs;
  const distanceCm = last?.distanceCm ?? null;
  const opposite =
    run.direction === 'moving-forward' ? 'moving-backward' : 'moving-forward';
  const integrated = run.task === 'integrated-task',
    charging = integrated || run.task === 'charging';
  const phase = stages(charging ? rows : [], integrated);
  const { dockAt, chargeAt, targetAt } = phase;
  const chargeDelayMs =
    dockAt !== null && chargeAt !== null ? chargeAt - dockAt : null;
  const parcelVisible =
    rows.length > 0 && rows.every((r) => r.parcel === 'visible');
  const verified =
    parcelVisible &&
    rows.every(
      (r) =>
        r.checks?.floorContact === false &&
        r.checks.assisted === false &&
        r.checks.boxDropped === false,
    ) &&
    (!charging || (phase.confirmed && phase.autonomous)) &&
    (!integrated || phase.wearable) &&
    (run.task !== 'robot-guidance' ||
      rows.some(
        (r) => r.motion === run.direction && r.checks?.wearable === true,
      ));
  function verdict() {
    if (run.violations?.[0]) return run.violations[0].reason;
    if (rows.some((r) => r.checks?.boxDropped)) return 'dropped';
    if (rows.some((r) => r.checks?.floorContact)) return 'contact';
    if (rows.some((r) => r.checks?.assisted)) return 'assisted';
    if (run.fell) return 'fallen';
    if (aborted) return 'aborted';
    if (gap) return 'gap';
    switch (run.task) {
      case 'static-balance':
        if (durationMs < 28000) return 'short';
        if (durationMs < 30000) return 'tolerance';
        if (rows.some((r) => r.motion !== 'stationary')) return 'unstable';
        return 'hold';
      case 'robot-guidance':
        if (distanceCm === null || rows.some((r) => r.distanceCm === null))
          return 'gap';
        if (rows.some((r) => r.motion === opposite)) return 'wrongDirection';
        if (
          !rows.some((r) => r.motion === run.direction) ||
          rows.some((r) => r.motion === 'moving' || r.motion === 'unknown')
        )
          return 'unclear';
        return distanceCm >= 80 && distanceCm <= 120 ? 'travel' : 'range';
      case 'charging':
      case 'integrated-task':
        if (integrated && !parcelVisible) return 'box';
        if (integrated && targetAt === null) return 'wait';
        if (dockAt === null || rows.some((r) => r.inDock == null))
          return 'docking';
        if (
          rows.some((r) => r.charging === null) ||
          !rows.some((r) => r.charging === false && r.at <= dockAt) ||
          rows.some(
            (r) => r.charging && r.packetAt !== null && r.packetAt < dockAt,
          )
        )
          return 'chargeUnknown';
        if (phase.late && phase.confirmed) return 'late';
        if (chargeDelayMs === null || chargeDelayMs > 5000)
          return 'chargeUnknown';
        if (!rows.some((r) => r.at >= dockAt && r.battery !== null))
          return 'battery';
        return integrated ? 'completed' : 'charged';
    }
  }
  const reason = verdict();
  const failed =
    ['contact', 'assisted', 'dropped', 'late'].includes(reason) ||
    reason === 'fallen' ||
    reason === 'short' ||
    reason === 'wrongDirection' ||
    reason === 'range';
  return {
    id: 'sealed-' + run.startedAt + '-' + Math.random().toString(36).slice(2),
    task: run.task,
    direction: run.direction,
    source: run.source,
    startedAt: run.startedAt,
    durationMs,
    frames: frames
      .filter((f) => f.at >= run.start && f.at <= now)
      .map((f) => ({ ...f, at: f.at - run.start })),
    violations: run.violations ?? [],
    calibration: run.calibration ?? null,
    course: run.course ?? {},
    parcelVisible,
    targetMs: targetAt === null ? null : targetAt - run.start,
    dockMs: dockAt === null ? null : dockAt - run.start,
    chargeDelayMs,
    passed:
      verified && ['hold', 'travel', 'completed', 'charged'].includes(reason),
    distanceCm,
    reason,
    failed,
    observations: rows.map((r) => ({
      ...r,
      at: r.at - run.start,
      packetAt: r.packetAt === null ? null : r.packetAt - run.start,
    })),
  } as const;
}
export type Report = ReturnType<typeof finish>;
