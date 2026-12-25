// Presents one account's cloud data as the folder tree the file sync engine expects.
// Progress, notes, covers and indexes are stored in Firestore; every other file (books, fonts)
// goes to the account's own drive, with only a record of it in Firestore.
import type { DocumentReference, Firestore } from '@firebase/firestore/lite';
import {
  FileSyncError,
  type FileSyncErrorCode,
  type FileSyncProvider,
} from '@/services/sync/file/provider';
import type { CozyDrive, CozyDriveKind } from './cozyDrive';

type FirestoreSdk = typeof import('@firebase/firestore/lite');
type InDrive = { drivePath: string | null; drive?: CozyDriveKind; driveOwner?: string | null };
type FileRecord = { size: number; etag: string } & InDrive;

export interface CozyDrives {
  /** Where new files go; null until one is connected. */
  active(): CozyDriveKind | null;
  isReady(kind: CozyDriveKind): boolean;
  owner(kind: CozyDriveKind): string | null;
  open(kind: CozyDriveKind): CozyDrive;
}

export interface CozyFilesOptions {
  sdk: FirestoreSdk;
  db: Firestore;
  uid: string;
  drives: CozyDrives;
  /** Throws when this account may no longer sync. */
  assertAllowed?: () => void;
  onConfigWritten?: (bookHash: string, body: string) => void;
}

// A Firestore document holds 1 MiB, and one write 10 MiB.
const PART_BYTES = 900_000;
const MAX_FIRESTORE_BYTES = 9_000_000;
const MAX_COVER_BYTES = 2_000_000;
const FIRST_PART = '000';
const BOOKS_FOLDER = 'Readest|books';
const BOOK_ENTRY = /^Readest\|books\|([^|]+)\|([^|]+)$/;

const idOf = (path: string) => path.split('/').filter(Boolean).join('|');

const CODES: Record<string, FileSyncErrorCode> = {
  unauthenticated: 'AUTH_FAILED',
  'permission-denied': 'AUTH_FAILED',
  unavailable: 'NETWORK',
  'deadline-exceeded': 'NETWORK',
  'resource-exhausted': 'NETWORK',
};
const toSyncError = (error: unknown) => {
  if (error instanceof FileSyncError) return error;
  const { code = '', message = String(error) } = (error ?? {}) as {
    code?: string;
    message?: string;
  };
  return new FileSyncError(message, CODES[code.replace('firestore/', '')] ?? 'UNKNOWN');
};

const digest = async (bytes: Uint8Array<ArrayBuffer>) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');

const isDriveFile = (id: string) => !/\|(cover\.png|[^|]+\.json)$/.test(id);

/** One folder per file, named so that people can find the book in their drive. */
const drivePathOf = (id: string) => {
  const name = id.split('|').pop()!;
  const hash = isDriveFile(id) && BOOK_ENTRY.exec(id)?.[1];
  if (!hash) return `/Cozy Reader/Other/${id}/${name}`;
  return `/Cozy Reader/Books/${name.replace(/\.[^.]+$/, '')} [${hash.slice(0, 8)}]/${name}`;
};
const DRIVE_KINDS: CozyDriveKind[] = ['gdrive', 'onedrive'];
// Records from before OneDrive do not name their drive.
const driveOf = (record: InDrive): CozyDriveKind => record.drive ?? 'gdrive';
const trashed = (record: InDrive) => ({
  drivePath: record.drivePath,
  drive: driveOf(record),
  driveOwner: record.driveOwner ?? null,
});
const parentOf = (path: string) => path.slice(0, path.lastIndexOf('/'));

export interface CozyFiles extends FileSyncProvider {
  /** Deletes drive files whose book was deleted while the drive was not connected. */
  emptyTrash(): Promise<void>;
}

export function createCozyFiles(options: CozyFilesOptions): CozyFiles {
  const { sdk, db, uid, drives, assertAllowed, onConfigWritten } = options;
  const own = (name: string) => sdk.collection(db, 'users', uid, name);
  const fileRef = (id: string) => sdk.doc(own('files'), id);
  // The same file can wait for deletion in one drive while it is kept in the other.
  const trashRef = (id: string, kind: CozyDriveKind) =>
    sdk.doc(own('trash'), kind === 'gdrive' ? id : `${kind}:${id}`);
  const bookList = sdk.doc(own('folders'), BOOKS_FOLDER);
  const listed = new Set<string>();

  const run = async <T>(action: () => Promise<T>): Promise<T> => {
    try {
      assertAllowed?.();
      return await action();
    } catch (error) {
      throw toSyncError(error);
    }
  };
  const recordOf = async (id: string) =>
    (await sdk.getDoc(fileRef(id))).data() as FileRecord | undefined;
  const filesUnder = async (folderId: string) => {
    const prefix = `${folderId}|`;
    const snapshot = await sdk.getDocs(
      sdk.query(
        own('files'),
        sdk.where(sdk.documentId(), '>=', prefix),
        sdk.where(sdk.documentId(), '<', `${prefix}\uf8ff`),
      ),
    );
    return snapshot.docs.map((doc) => ({
      ref: doc.ref as DocumentReference,
      id: doc.id,
      record: doc.data() as FileRecord,
    }));
  };

  const write = async (path: string, bytes: Uint8Array<ArrayBuffer>, type: string) => {
    const id = idOf(path);
    const limit = id.endsWith('.json') ? MAX_FIRESTORE_BYTES : MAX_COVER_BYTES;
    const toDrive = isDriveFile(id) || bytes.byteLength > limit;
    const drivePath = toDrive ? drivePathOf(id) : null;
    const kind = drives.active() ?? 'gdrive';
    const before = drivePath ? await recordOf(id) : undefined;
    if (drivePath) await drives.open(kind).writeBinary(drivePath, bytes.buffer, type);

    const batch = sdk.writeBatch(db);
    batch.set(fileRef(id), {
      size: bytes.byteLength,
      etag: await digest(bytes),
      drivePath,
      ...(drivePath ? { drive: kind, driveOwner: drives.owner(kind) } : {}),
      updatedAt: sdk.serverTimestamp(),
    });
    if (drivePath) {
      batch.delete(trashRef(id, kind));
      if (before?.drivePath && driveOf(before) !== kind)
        batch.set(trashRef(id, driveOf(before)), trashed(before));
      batch.delete(sdk.doc(fileRef(id), 'parts', FIRST_PART));
    } else {
      const count = Math.max(1, Math.ceil(bytes.byteLength / PART_BYTES));
      for (let index = 0; index < count; index++) {
        const part = bytes.subarray(index * PART_BYTES, (index + 1) * PART_BYTES);
        batch.set(sdk.doc(fileRef(id), 'parts', String(index).padStart(FIRST_PART.length, '0')), {
          // A shorter version leaves the old tail behind; readers stop at the first count.
          count,
          data: sdk.Bytes.fromUint8Array(part),
        });
      }
    }
    const hash = BOOK_ENTRY.exec(id)?.[1];
    if (hash && !listed.has(hash))
      batch.set(bookList, { names: sdk.arrayUnion(hash) }, { merge: true });
    await batch.commit();
    if (hash) listed.add(hash);
  };

  const read = async (path: string): Promise<Uint8Array<ArrayBuffer> | null> => {
    const id = idOf(path);
    if (!isDriveFile(id)) {
      const { docs } = await sdk.getDocs(sdk.collection(fileRef(id), 'parts'));
      if (docs[0]?.id === FIRST_PART) {
        const count = docs[0].data()['count'] as number;
        if (docs.length < count)
          throw new FileSyncError(`Incomplete cloud file: ${path}`, 'UNKNOWN');
        const parts = docs
          .slice(0, count)
          .map((doc) => (doc.data()['data'] as { toUint8Array(): Uint8Array }).toUint8Array());
        const bytes = new Uint8Array(parts.reduce((size, part) => size + part.byteLength, 0));
        parts.forEach((part, index) => bytes.set(part, index * PART_BYTES));
        return bytes;
      }
    }
    const record = await recordOf(id);
    if (!record?.drivePath) return null;
    const kind = driveOf(record);
    const body = await drives.open(kind).readBinary(record.drivePath);
    if (body) return new Uint8Array(body);
    if ((record.driveOwner ?? null) !== drives.owner(kind))
      throw new FileSyncError(`${path} is in another ${kind} account`, 'NETWORK');
    // Removed in the drive itself. Without its record, a device that has the file sends it again.
    await sdk.deleteDoc(fileRef(id));
    return null;
  };

  const remove = async (folderId: string) => {
    const files = await filesUnder(folderId);
    for (const { ref, id, record } of files) {
      const parts = await sdk.getDocs(sdk.collection(ref, 'parts'));
      const batch = sdk.writeBatch(db);
      parts.docs.forEach((part) => batch.delete(part.ref));
      if (record.drivePath) batch.set(trashRef(id, driveOf(record)), trashed(record));
      batch.delete(ref);
      await batch.commit();
    }
    const [root, books, hash, ...rest] = folderId.split('|');
    if (`${root}|${books}` === BOOKS_FOLDER && hash && rest.length === 0) {
      await sdk.setDoc(bookList, { names: sdk.arrayRemove(hash) }, { merge: true });
      listed.delete(hash);
    }
    if (files.some(({ record }) => record.drivePath)) await emptyTrash();
  };

  const emptyTrash = async () => {
    if (!DRIVE_KINDS.some((kind) => drives.isReady(kind))) return;
    const { docs } = await sdk.getDocs(own('trash'));
    for (const doc of docs) {
      const entry = doc.data() as InDrive;
      const kind = driveOf(entry);
      if (!drives.isReady(kind) || (entry.driveOwner ?? null) !== drives.owner(kind)) continue;
      try {
        await drives.open(kind).deleteDir(parentOf(entry.drivePath!));
        await sdk.deleteDoc(doc.ref);
      } catch (error) {
        // Stays in the trash for the next time the drive is connected.
        console.warn('[cozy] drive file not deleted', error);
      }
    }
  };

  return {
    rootPath: '/',
    readBinary: (path) => run(async () => (await read(path))?.buffer ?? null),
    readText: (path) =>
      run(async () => {
        const bytes = await read(path);
        return bytes && new TextDecoder().decode(bytes);
      }),
    head: (path) =>
      run(async () => {
        const record = await recordOf(idOf(path));
        return record ? { size: record.size, etag: record.etag } : null;
      }),
    list: (path) =>
      run(async () => {
        const id = idOf(path);
        const parent = path.replace(/\/+$/, '');
        const entry = (name: string, isDirectory: boolean, size?: number) => ({
          name,
          path: `${parent}/${name}`,
          isDirectory,
          size,
        });
        if (id === BOOKS_FOLDER) {
          const names = ((await sdk.getDoc(bookList)).data()?.['names'] ?? []) as string[];
          names.forEach((name) => listed.add(name));
          return names.map((name) => entry(name, true));
        }
        const folders = new Set<string>();
        const files = [];
        for (const { id: fileId, record } of await filesUnder(id)) {
          const [name, ...below] = fileId.slice(id.length + 1).split('|');
          if (below.length > 0) folders.add(name!);
          else files.push(entry(name!, false, record.size));
        }
        return [...[...folders].map((name) => entry(name, true)), ...files];
      }),
    writeText: (path, body, type = 'application/json') =>
      run(async () => {
        await write(path, new TextEncoder().encode(body), type);
        const [, hash, name] = BOOK_ENTRY.exec(idOf(path)) ?? [];
        if (hash && name === 'config.json') onConfigWritten?.(hash, body);
      }),
    writeBinary: (path, body, type = 'application/octet-stream') =>
      run(() => write(path, new Uint8Array(body), type)),
    // Folders exist through their files.
    async ensureDir() {},
    deleteDir: (path) => run(() => remove(idOf(path))),
    emptyTrash: () => run(emptyTrash),
  };
}
