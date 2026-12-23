let database: Promise<IDBDatabase> | undefined;
function open() {
  return (database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('balancebot-logs', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('logs');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));
}
async function run<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
) {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction('logs', mode);
    const req = operation(tx.objectStore('logs'));
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = () => reject(tx.error);
  });
}
export async function keys(prefix = 'session-') {
  return (await run('readonly', (s) => s.getAllKeys()))
    .map(String)
    .filter((k) => k.startsWith(prefix));
}
export async function read(key: string): Promise<string> {
  return run('readonly', (s) => s.get(key));
}
export async function write(key: string, value: string) {
  await run('readwrite', (s) => s.put(value, key));
}
export async function append(key: string, value: string) {
  await run('readwrite', (s) => s.add(value, key));
}

export async function reportKey() {
  const name = 'key-report-v1';
  const get = () => run<CryptoKey | undefined>('readonly', (s) => s.get(name));
  const stored = await get();
  if (stored) return stored;
  const key = await crypto.subtle.generateKey(
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  try {
    await run('readwrite', (s) => s.add(key, name));
    return key;
  } catch (error) {
    const concurrent = await get();
    if (concurrent) return concurrent;
    throw error;
  }
}
