import { Directory, File, Paths } from 'expo-file-system';
function folder() {
  const dir = new Directory(Paths.document, 'telemetry-logs');
  if (!dir.exists) dir.create({ idempotent: true });
  return dir;
}
export async function keys() {
  return folder()
    .list()
    .map((f) => f.name)
    .filter((k) => k.startsWith('session-'));
}
export async function read(key: string) {
  return new File(folder(), key).text();
}
export async function write(key: string, value: string) {
  await new File(folder(), key).write(value);
}
