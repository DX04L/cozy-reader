import { currentCozyAccount } from '@/services/cozyAccount';
import { cozyFirebase } from '@/services/cozyFirebase';
import { pageProfileId } from '@/services/cozyProfile';
import { FileSyncError, type FileSyncProvider } from '@/services/sync/file/provider';
import { activeCozyDrive, cozyDriveOwner, createCozyDrive, isCozyDriveReady } from './cozyDrive';
import { createCozyFiles } from './cozyFiles';
import { createCozyNotes } from './cozyNotes';

/** Sync can run only for the account whose data this page shows. */
export const canCozySync = () => {
  const uid = pageProfileId();
  return !!uid && currentCozyAccount()?.uid === uid;
};

async function connect() {
  const uid = pageProfileId();
  const { db, store: sdk } = await cozyFirebase();
  const files = createCozyFiles({
    sdk,
    db,
    uid,
    drives: {
      active: activeCozyDrive,
      isReady: isCozyDriveReady,
      owner: cozyDriveOwner,
      open: createCozyDrive,
    },
    assertAllowed() {
      if (!canCozySync()) throw new FileSyncError('Signed out', 'AUTH_FAILED');
    },
    onConfigWritten: (bookHash, body) => void notes.configWritten(bookHash, body),
  });
  const notes = createCozyNotes({ sdk, db, uid, readText: files.readText });
  return { files, notes };
}

let connection: ReturnType<typeof connect> | null = null;
const connected = () => {
  connection ??= connect().catch((error) => {
    connection = null;
    throw error;
  });
  return connection;
};

/** Cozy Reader's own cloud: Firestore, plus the account's own drive for its books. */
export const buildCozyProvider = async (): Promise<FileSyncProvider | null> =>
  canCozySync() ? (await connected()).files : null;

/** Finishes what had to wait for the drive: notes documents and deleted books. */
export async function catchUpCozyDrive() {
  if (!canCozySync() || !isCozyDriveReady()) return;
  const { files, notes } = await connected();
  await files.emptyTrash();
  await notes.flush();
}
