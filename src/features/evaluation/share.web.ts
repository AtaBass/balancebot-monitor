import type { Report } from './session';
import { csv, html } from './output';
export async function share(r: Report, format: 'csv' | 'pdf') {
  if (format === 'csv') {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(
      new Blob(['\uFEFF', csv(r)], { type: 'text/csv;charset=utf-8' }),
    );
    a.download = r.id + '.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    return;
  }
  const frame = document.createElement('iframe');
  frame.style.cssText =
    'position:fixed;left:-2000px;width:800px;height:1100px;border:0';
  frame.onload = () => {
    frame.contentWindow?.print();
    setTimeout(() => frame.remove(), 60000);
  };
  frame.srcdoc = html(r);
  document.body.appendChild(frame);
}
