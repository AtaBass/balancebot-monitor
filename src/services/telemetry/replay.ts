import rows from './fieldReplay.json';
import { fromRecord } from './rbt1';
import { parseRobotStatus } from './robotStatus';

// robot_20261217_120958.csv, seq 10218..14617. Keep one in twenty
// samples at the nominal 200 Hz cadence, preserving original timestamps.
export const replayStepMs = 100;
export const replayDurationMs = rows.length * replayStepMs;
const base = parseRobotStatus({ mod: 'DENGE', ayar: { akuOlc: 0 } })!;
export function replayAt(elapsedMs: number) {
  const index = Math.floor(elapsedMs / replayStepMs) % rows.length;
  return fromRecord(rows[index]!, base);
}
