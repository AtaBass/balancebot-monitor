import { frame } from './demoFrame';
import { fallAt } from './fallDemo';
import { replayAt, replayDurationMs } from './replay';
import { parseRobotStatus } from './robotStatus';

const gloveMs = 24000;
const fallsMs = 24000;
const gapMs = 5000;
export const cycleMs = replayDurationMs + gloveMs + fallsMs + gapMs;

export function simulationAt(elapsed: number) {
  const time = elapsed % cycleMs;
  if (time < replayDurationMs)
    return { phase: 'recording', data: replayAt(time) } as const;
  const glove = time - replayDurationMs;
  if (glove < gloveMs) {
    const data = parseRobotStatus(frame(false, glove))!;
    return { phase: data.charging ? 'charging' : 'glove', data } as const;
  }
  const fall = glove - gloveMs;
  if (fall < fallsMs)
    return {
      phase: fall < 12000 ? 'forward' : 'backward',
      data: fallAt(fall),
    } as const;
  // Stop publishing so the normal freshness watchdog detects the interruption.
  return { phase: 'gap', data: null } as const;
}
export type DemoPhase = ReturnType<typeof simulationAt>['phase'];
