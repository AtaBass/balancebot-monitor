import { create } from 'zustand';
import * as storage from '../logs/storage';
import type { Report } from './session';
import { seal, verify } from './archive';
import { strings } from '../../i18n';
export const useReports = create<{
  items: Report[];
  error: boolean;
  corrupt: boolean;
  pending: number;
}>(() => ({ items: [], error: false, corrupt: false, pending: 0 }));
function summary(report: Report) {
  return { ...report, frames: [] };
}
export async function saveReport(report: Report) {
  useReports.setState((s) => ({ pending: s.pending + 1, error: false }));
  try {
    await storage.append(report.id, await seal(report));
    generation++;
    useReports.setState((s) => ({
      items: [summary(report), ...s.items.filter((r) => r.id !== report.id)],
    }));
  } catch {
    useReports.setState({ error: true });
  } finally {
    useReports.setState((s) => ({ pending: s.pending - 1 }));
  }
}
export async function readReport(id: string) {
  const text = await storage.read(id);
  if (id.startsWith('sealed-')) return verify(id, text);
  const old: Report = JSON.parse(text);
  if (
    !/^evaluation-\d+-[a-z0-9]+$/.test(id) ||
    old.id !== id ||
    !Array.isArray(old.observations) ||
    !Object.hasOwn(strings.tests.tasks, old.task) ||
    !Object.hasOwn(strings.tests.reasons, old.reason)
  )
    throw Error('Invalid legacy entry');
  return { ...old, passed: false, frames: [] };
}
let generation = 0;
export async function loadReports() {
  const token = ++generation;
  try {
    const ids = [
      ...(await storage.keys('sealed-')),
      ...(await storage.keys('evaluation-')),
    ];
    const items: Report[] = [];
    let corrupt = false;
    for (const id of ids) {
      if (token !== generation) return;
      try {
        items.push(summary(await readReport(id)));
      } catch {
        corrupt = true;
      }
    }
    if (token === generation)
      useReports.setState({
        items: [...items].sort((a, b) => b.startedAt - a.startedAt),
        corrupt,
      });
  } catch {
    useReports.setState({ error: true });
  }
}
