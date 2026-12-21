import { StorageAccessFramework as SAF } from 'expo-file-system/legacy';
import { mmkv, useFollow } from '../store/follow';

const FILE = 'scoreline-backup';
const DIR_KEY = 'backupDir';
const LAST_KEY = 'lastBackup';
// SAF's own helper leaves the slashes unencoded, which the picker ignores for nested folders.
const HINT_ID = encodeURIComponent('primary:Download/Scoreline');
const HINT = `content://com.android.externalstorage.documents/tree/${HINT_ID}/document/${HINT_ID}`;

export const backupDir = () => mmkv.getString(DIR_KEY) ?? null;
export const lastBackup = () => mmkv.getNumber(LAST_KEY) ?? 0;

// Turns a SAF tree URI into the path people see in a file manager.
export function prettyDir(uri: string | null) {
  if (!uri) return null;
  const tree = decodeURIComponent(uri).split('/tree/')[1]?.split('/document/')[0];
  return tree ? tree.replace(/^[^:]*:/, '') || 'Internal storage' : uri;
}

export async function pickBackupDir(): Promise<string | null> {
  const r = await SAF.requestDirectoryPermissionsAsync(HINT);
  if (!r.granted) return null;
  mmkv.set(DIR_KEY, r.directoryUri);
  return r.directoryUri;
}

function snapshot() {
  const { leagues, teams, notif, quiet, tracking, briefings } = useFollow.getState();
  return { app: 'scoreline', version: 1, exportedAt: new Date().toISOString(), data: { leagues, teams, notif, quiet, tracking, briefings } };
}

async function findFile(dir: string) {
  const files = await SAF.readDirectoryAsync(dir);
  return files.find((f) => decodeURIComponent(f).endsWith(`/${FILE}.json`)) ?? null;
}

export async function backupNow(dir = backupDir()) {
  if (!dir) throw new Error('No backup folder chosen');
  const uri = (await findFile(dir)) ?? (await SAF.createFileAsync(dir, FILE, 'application/json'));
  await SAF.writeAsStringAsync(uri, JSON.stringify(snapshot(), null, 2));
  mmkv.set(LAST_KEY, Date.now());
}

export interface BackupFile {
  exportedAt: string;
  data: ReturnType<typeof snapshot>['data'];
}

export async function readBackup(dir: string): Promise<BackupFile | null> {
  const uri = await findFile(dir);
  if (!uri) return null;
  const j = JSON.parse(await SAF.readAsStringAsync(uri));
  if (j?.app !== 'scoreline' || !j.data) throw new Error("That file isn't a Scoreline backup");
  return j;
}

export function applyBackup(b: BackupFile) {
  const cur = useFollow.getState();
  const d = b.data;
  useFollow.setState({
    leagues: d.leagues ?? cur.leagues,
    teams: d.teams ?? cur.teams,
    notif: { ...cur.notif, ...d.notif },
    tracking: d.tracking ?? cur.tracking,
    briefings: d.briefings ?? cur.briefings,
    quiet: d.quiet ?? cur.quiet,
    onboarded: true,
  });
}
