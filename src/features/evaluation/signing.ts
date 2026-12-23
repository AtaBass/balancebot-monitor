import { hmac } from '@noble/hashes/hmac';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils';
async function loadKey() {
  const store = await import('expo-secure-store');
  const name = 'report-key-v1';
  const saved = await store.getItemAsync(name);
  if (saved) return hexToBytes(saved);
  const crypto = await import('expo-crypto');
  const bytes = await crypto.getRandomBytesAsync(32);
  await store.setItemAsync(name, bytesToHex(bytes), {
    keychainAccessible: store.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
  return bytes;
}
let key: ReturnType<typeof loadKey> | undefined;
export async function sign(payload: string) {
  const secret = await (key ??= loadKey().catch((e) => {
    key = undefined;
    throw e;
  }));
  return bytesToHex(hmac(sha256, secret, utf8ToBytes(payload)));
}
