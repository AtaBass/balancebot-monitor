import type { Report } from './session';
import { sign } from './signing';
export async function seal(report: Report) {
  const payload = JSON.stringify(report);
  return JSON.stringify({ payload, tag: await sign(payload) });
}
export async function verify(id: string, text: string): Promise<Report> {
  const { payload, tag } = JSON.parse(text);
  if (
    typeof payload !== 'string' ||
    typeof tag !== 'string' ||
    tag !== (await sign(payload))
  )
    throw Error('Invalid report');
  const item: Report = JSON.parse(payload);
  if (item.id !== id || !id.startsWith('sealed-'))
    throw Error('Wrong report ID');
  return item;
}
