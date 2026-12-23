import type { EvaluationTask } from '../../models/evaluation';
import { begin, record, finish } from './session';

// Virtual clock, no camera or transport. Both paths use the production rules.
export function rehearse(task: EvaluationTask, fault = false) {
  const run = begin(task, 'moving-forward', 'simulation', 0);
  const integrated = task === 'integrated-task';
  const dock = integrated ? 11 : 3;
  const end =
    task === 'static-balance' ? 30 : task === 'robot-guidance' ? 5 : dock + 5;
  for (let i = 0; i <= end; i++) {
    const driving =
      task === 'robot-guidance'
        ? i > 0 && i < 5
        : integrated
          ? (i > 0 && i < 3) || (i >= 9 && i < dock)
          : task === 'charging' && i > 0 && i < dock;
    const at = i * 1000;
    const station = (integrated || task === 'charging') && i >= dock;
    record(
      run,
      {
        at,
        x: 80,
        y: 180 - Math.min(i, 4) * 20,
        motion: driving ? 'moving-forward' : 'stationary',
        distanceCm:
          task === 'robot-guidance' ? Math.min(i, 4) * (fault ? 16 : 25) : null,
        turnDeg: null,
        inDock: station,
        inTarget: integrated && i >= 3 && i <= 8,
        parcel: 'visible',
      },
      {
        source: 'simulation',
        receivedAtMs: at,
        data: {
          timestamp: at,
          tiltAngleDeg: driving ? 3 : 0,
          charging: station && i >= dock + 4 && !(fault && task === 'charging'),
          batteryLevelPercent: 57,
          checks: {
            floorContact: fault && task === 'static-balance' && i === 9,
            assisted: false,
            boxDropped: fault && integrated && i === 2,
            autonomous: driving && (!integrated || i >= 9),
            wearable: driving && i < 5,
            docked: station,
          },
        },
      },
    );
  }
  return finish(run, end * 1000);
}
