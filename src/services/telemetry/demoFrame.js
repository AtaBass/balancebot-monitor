function frame(api, ms) {
  const phase = (ms % 24000) / 1000;
  const charging = phase >= 18;
  const pitch = charging ? 0 : 10 * Math.sin((phase * Math.PI) / 3);
  const yaw = charging ? 0 : 45 * Math.sin((phase * Math.PI) / 9);
  const speed = charging ? 0 : 0.12 * Math.cos((phase * Math.PI) / 9);
  const path = charging
    ? 0
    : ((0.12 * 9) / Math.PI) * Math.sin((phase * Math.PI) / 9);
  const common = {
    simulation: true,
    mod: charging ? 'HAZIR' : 'DENGE',
    sebep: 'Simülasyon',
  };
  if (api)
    return {
      ...common,
      t: ms,
      z: [
        path,
        speed,
        pitch,
        charging ? 0 : ((10 * Math.PI) / 3) * Math.cos((phase * Math.PI) / 3),
        yaw,
        (speed * 45 * Math.PI) / (9 * 0.12),
      ],
      vbat: 11.1,
      yatik: 0,
      u: [speed * 9, speed * 8],
      mpu: 1,
      us: 680,
    };
  const angle = (pitch * Math.PI) / 180;
  return {
    ...common,
    v: 2,
    t_ms: ms,
    durus: { egim: pitch, yon: yaw, hiz: speed, yol: path },
    enerji: {
      aku_yuzde: charging ? 73 : 72,
      aku_v: 11.6,
      sarj_bagli: charging,
      sarj_durum: charging ? 'SARJ_OLUYOR' : 'YOK',
    },
    eldiven: {
      bagli: true,
      jest: charging ? 'DUR' : speed > 0 ? 'ILERI' : 'GERI',
      q: [Math.cos(angle), 0, 0, Math.sin(angle)],
    },
  };
}
module.exports = { frame };
