import type { Report } from './session';
import { strings as t } from '../../i18n';
const c = t.tests;
export function outcome(report: Report) {
  return report.passed
    ? c.passed
    : report.failed
      ? c.failed
      : ['hold', 'travel', 'charged', 'completed'].includes(report.reason)
        ? c.partial
        : c.unknown;
}
export function csv(r: Report) {
  const rows = r.observations.map((o) =>
    [
      r.id,
      r.source,
      r.task,
      r.direction,
      r.reason,
      outcome(r),
      new Date(r.startedAt + o.at).toISOString(),
      o.at,
      o.packetAt,
      o.motion,
      o.x,
      o.y,
      o.foot?.x,
      o.foot?.y,
      o.distanceCm,
      o.turnDeg,
      o.pitch,
      o.tilted,
      o.charging,
      o.battery,
      o.parcel,
      o.inTarget,
      o.inDock,
      o.checks?.docked,
      o.checks?.autonomous,
      o.checks?.wearable,
      o.checks?.boxDropped,
      o.checks?.floorContact,
      o.checks?.assisted,
    ].join(','),
  );
  return [
    'id,source,task,direction,reason,result,utc,elapsed_ms,packet_ms,motion,x_px,y_px,foot_x_px,foot_y_px,distance_cm,turn_deg,pitch_deg,tilted,charging,battery_pct,parcel,target,dock,docked,autonomous,wearable,box_dropped,floor_contact,assisted',
    ...rows,
  ].join('\r\n');
}
export function html(r: Report) {
  const selected = r.frames.filter(
    (_, i, a) =>
      i === 0 || i === a.length - 1 || i === Math.floor(a.length / 2),
  );
  const rows = r.observations.filter(
    (_, i, a) => i % Math.ceil(a.length / 40) === 0 || i === a.length - 1,
  );
  return `<!doctype html><html lang="tr"><meta charset="utf-8"><style>body{font:14px sans-serif;color:#142637;padding:18px}h2{color:#12695e}td,th{padding:5px;text-align:left;border-bottom:1px solid #ddd}table{width:100%}figure{width:29%;margin:1%;display:inline-block}img{width:100%}</style><body>
 <h1>BalanceBot · ${c.tasks[r.task].title}</h1>
 <p>${r.source === 'simulation' ? t.common.simulation : r.source.toUpperCase()} · ${new Date(r.startedAt).toISOString()} · ${(r.durationMs / 1000).toFixed(2)} s</p>
 <small>${r.id}</small><h2>${outcome(r)}</h2><p>${c.reasons[r.reason]}</p>
 <p>${r.task === 'robot-guidance' ? t.camera.motions[r.direction] : ''} ${r.distanceCm == null ? '' : r.distanceCm.toFixed(1) + ' cm'} ${r.chargeDelayMs == null ? '' : c.delay + ' ' + Math.round(r.chargeDelayMs) + ' ms'}</p>
 ${selected.map((f) => `<figure><img src="${f.uri}"><figcaption>+${Math.round(f.at)} ms</figcaption></figure>`).join('') || c.noImages}
 <h3>${c.observations} · ${rows.length} / ${r.observations.length}</h3>
 <table><thead><tr><th>ms</th><th>${t.monitor.motion}</th><th>°</th><th>cm</th><th>${t.monitor.charging}</th><th>%</th></tr></thead>
 ${rows.map((o) => `<tr><td>${Math.round(o.at)}</td><td>${t.camera.motions[o.motion]}</td><td>${o.pitch?.toFixed(2) ?? '—'}</td><td>${o.distanceCm?.toFixed(1) ?? '—'}</td><td>${o.charging == null ? '—' : o.charging ? t.monitor.chargingOn : t.monitor.chargingOff}</td><td>${o.battery ?? '—'}</td></tr>`).join('')}</table></body></html>`;
}
