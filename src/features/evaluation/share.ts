import type { Report } from './session';
import { csv, html } from './output';
export async function share(r: Report, format: 'csv' | 'pdf') {
  const sharing = await import('expo-sharing');
  if (!(await sharing.isAvailableAsync())) throw Error('No share sheet');
  if (format === 'pdf') {
    const print = await import('expo-print');
    const { uri } = await print.printToFileAsync({ html: html(r) });
    return sharing.shareAsync(uri, { mimeType: 'application/pdf' });
  }
  const { File, Paths } = await import('expo-file-system');
  const file = new File(Paths.cache, r.id + '.csv');
  await file.write('\uFEFF' + csv(r));
  await sharing.shareAsync(file.uri, { mimeType: 'text/csv' });
}
