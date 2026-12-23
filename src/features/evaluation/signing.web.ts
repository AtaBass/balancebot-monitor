import { reportKey } from '../logs/storage.web';
export async function sign(payload: string) {
  const mac = await crypto.subtle.sign(
    'HMAC',
    await reportKey(),
    new TextEncoder().encode(payload),
  );
  return Array.from(new Uint8Array(mac), (v) =>
    v.toString(16).padStart(2, '0'),
  ).join('');
}
