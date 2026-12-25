import { beforeEach, expect, test, vi } from 'vitest';
import { createCozyFiles } from '@/services/sync/providers/cozy/cozyFiles';
import { FileSyncError } from '@/services/sync/file/provider';

// Just enough of the Firestore Lite SDK, over a map of document paths.
const documents = new Map<string, Record<string, unknown>>();
type Ref = { path: string; id: string };
const at = (path: string): Ref => ({ path, id: path.split('/').pop()! });
const snapshot = (ref: Ref) => ({ id: ref.id, ref, data: () => documents.get(ref.path) });
const put = (ref: Ref, data: Record<string, unknown>, options?: { merge?: boolean }) => {
  const before = (options?.merge && documents.get(ref.path)) || {};
  const next: Record<string, unknown> = { ...before };
  for (const [key, value] of Object.entries(data)) {
    const change = value as { union?: string; without?: string };
    const names = (next[key] ?? []) as string[];
    if (change?.union) next[key] = [...new Set([...names, change.union])];
    else if (change?.without) next[key] = names.filter((name) => name !== change.without);
    else next[key] = value;
  }
  documents.set(ref.path, next);
};
type Filter = [string, string];
const sdk = {
  collection: (parent: Partial<Ref>, ...rest: string[]) =>
    at([parent.path, ...rest].filter(Boolean).join('/')),
  doc: (parent: Ref, ...rest: string[]) => at([parent.path, ...rest].join('/')),
  documentId: () => 'id',
  where: (_: string, operator: string, value: string): Filter => [operator, value],
  query: (ref: Ref, ...filters: Filter[]) => ({ ...ref, filters }),
  getDoc: async (ref: Ref) => snapshot(ref),
  getDocs: async (ref: Ref & { filters?: Filter[] }) => ({
    docs: [...documents.keys()]
      .filter((path) => path.startsWith(`${ref.path}/`))
      .filter((path) => !path.slice(ref.path.length + 1).includes('/'))
      .map(at)
      .filter(({ id }) =>
        (ref.filters ?? []).every(([operator, value]) =>
          operator === '>=' ? id >= value : id < value,
        ),
      )
      .sort((a, b) => (a.id < b.id ? -1 : 1))
      .map(snapshot),
  }),
  setDoc: async (...args: Parameters<typeof put>) => put(...args),
  deleteDoc: async (ref: Ref) => void documents.delete(ref.path),
  writeBatch: () => {
    const writes: (() => void)[] = [];
    return {
      set: (...args: Parameters<typeof put>) => writes.push(() => put(...args)),
      delete: (ref: Ref) => writes.push(() => documents.delete(ref.path)),
      commit: async () => writes.forEach((write) => write()),
    };
  },
  serverTimestamp: () => 'now',
  arrayUnion: (union: string) => ({ union }),
  arrayRemove: (without: string) => ({ without }),
  Bytes: { fromUint8Array: (bytes: Uint8Array) => ({ toUint8Array: () => bytes.slice() }) },
};

const driveFiles = new Map<string, ArrayBuffer>();
const oneDriveFiles = new Map<string, ArrayBuffer>();
let connected = true;
let active: 'gdrive' | 'onedrive' = 'gdrive';
let microsoftAccount = 'ann@outlook.example';
const need = () => {
  if (!connected) throw new FileSyncError('The drive is not connected', 'NETWORK');
};
const driveOver = (driveFiles: Map<string, ArrayBuffer>) => ({
  readBinary: async (path: string) => {
    need();
    return driveFiles.get(path) ?? null;
  },
  writeBinary: async (path: string, body: ArrayBuffer) => {
    need();
    driveFiles.set(path, body);
  },
  deleteDir: async (path: string) => {
    need();
    for (const key of driveFiles.keys()) if (key.startsWith(`${path}/`)) driveFiles.delete(key);
  },
});
const onConfigWritten = vi.fn();
const create = () =>
  createCozyFiles({
    sdk: sdk as never,
    db: {} as never,
    uid: 'ann',
    drives: {
      active: () => active,
      isReady: () => connected,
      owner: (kind) => (kind === 'onedrive' ? microsoftAccount : null),
      open: (kind) => driveOver(kind === 'onedrive' ? oneDriveFiles : driveFiles),
    },
    onConfigWritten,
  });
const bytes = (size: number, fill = 7) => new Uint8Array(size).fill(fill).buffer;
const BOOK = '/Readest/books/0123456789abcdef';
const DRIVE_BOOK = '/Cozy Reader/Books/My Book [01234567]/My Book.epub';

beforeEach(() => {
  documents.clear();
  driveFiles.clear();
  oneDriveFiles.clear();
  connected = true;
  active = 'gdrive';
  microsoftAccount = 'ann@outlook.example';
  onConfigWritten.mockClear();
});

test('progress and notes are kept without a drive, under the account only', async () => {
  connected = false;
  const files = create();
  await files.writeText(`${BOOK}/config.json`, '{"進度":1}');
  expect(await create().readText(`${BOOK}/config.json`)).toBe('{"進度":1}');
  expect(onConfigWritten).toHaveBeenCalledWith('0123456789abcdef', '{"進度":1}');
  expect([...documents.keys()].every((path) => path.startsWith('users/ann/'))).toBe(true);
  expect(await files.readText('/Readest/library.json')).toBeNull();
  expect(await files.head('/Readest/library.json')).toBeNull();
});

test('a file over the document limit is split, and a shorter version replaces it whole', async () => {
  const files = create();
  const long = 'x'.repeat(2_000_000);
  await files.writeText('/Readest/library.json', long);
  expect(await files.readText('/Readest/library.json')).toBe(long);
  const before = (await files.head('/Readest/library.json'))!.etag;
  await files.writeText('/Readest/library.json', 'short');
  expect(await files.readText('/Readest/library.json')).toBe('short');
  expect(await files.head('/Readest/library.json')).toMatchObject({ size: 5 });
  expect((await files.head('/Readest/library.json'))!.etag).not.toBe(before);
});

test('book files go to the drive; other devices see them before connecting it', async () => {
  const files = create();
  await files.writeText(`${BOOK}/config.json`, '{}');
  await files.writeBinary(`${BOOK}/cover.png`, bytes(10));
  await files.writeBinary(`${BOOK}/My Book.epub`, bytes(3_000_000));
  expect([...driveFiles.keys()]).toEqual([DRIVE_BOOK]);
  connected = false;
  const other = create();
  expect((await other.list('/Readest/books')).map((entry) => entry.name)).toEqual([
    '0123456789abcdef',
  ]);
  expect((await other.list(BOOK)).map((entry) => entry.name).sort()).toEqual([
    'My Book.epub',
    'config.json',
    'cover.png',
  ]);
  expect((await other.readBinary(`${BOOK}/cover.png`))!.byteLength).toBe(10);
  await expect(other.readBinary(`${BOOK}/My Book.epub`)).rejects.toMatchObject({ code: 'NETWORK' });
  connected = true;
  expect((await other.readBinary(`${BOOK}/My Book.epub`))!.byteLength).toBe(3_000_000);
});

test('a failed upload leaves no record that the book is in the cloud', async () => {
  connected = false;
  const files = create();
  await expect(files.writeBinary(`${BOOK}/My Book.epub`, bytes(5))).rejects.toThrow();
  expect(await files.head(`${BOOK}/My Book.epub`)).toBeNull();
});

test('a book removed in the drive itself can be uploaded again', async () => {
  const files = create();
  await files.writeBinary(`${BOOK}/My Book.epub`, bytes(5));
  driveFiles.clear();
  expect(await files.readBinary(`${BOOK}/My Book.epub`)).toBeNull();
  expect(await files.head(`${BOOK}/My Book.epub`)).toBeNull();
});

test('a book deleted without the drive leaves it when the drive is back', async () => {
  const files = create();
  await files.writeText(`${BOOK}/config.json`, '{}');
  await files.writeBinary(`${BOOK}/My Book.epub`, bytes(5));
  connected = false;
  await files.deleteDir(BOOK);
  expect(await files.list('/Readest/books')).toEqual([]);
  expect(await files.list(BOOK)).toEqual([]);
  expect(driveFiles.size).toBe(1);
  connected = true;
  await create().emptyTrash();
  expect(driveFiles.size).toBe(0);
  expect([...documents.keys()].filter((path) => path.includes('/trash/'))).toEqual([]);
});

test('a book added again is not deleted by its old trash entry', async () => {
  const files = create();
  await files.writeBinary(`${BOOK}/My Book.epub`, bytes(5));
  connected = false;
  await files.deleteDir(BOOK);
  connected = true;
  await files.writeBinary(`${BOOK}/My Book.epub`, bytes(6));
  await files.emptyTrash();
  expect(driveFiles.has(DRIVE_BOOK)).toBe(true);
});

test('after changing drives, new files go to the new one and earlier ones still open', async () => {
  const files = create();
  await files.writeBinary(`${BOOK}/My Book.epub`, bytes(5));
  active = 'onedrive';
  await files.writeBinary('/Readest/books/fedcba9876543210/Other.epub', bytes(6));
  expect([...oneDriveFiles.keys()]).toEqual(['/Cozy Reader/Books/Other [fedcba98]/Other.epub']);
  expect((await files.readBinary(`${BOOK}/My Book.epub`))!.byteLength).toBe(5);
  expect(driveFiles.size).toBe(1);
});

test('a file sent again to the new drive is cleared from the old one only', async () => {
  const files = create();
  await files.writeBinary(`${BOOK}/My Book.epub`, bytes(5));
  active = 'onedrive';
  await files.writeBinary(`${BOOK}/My Book.epub`, bytes(6));
  await files.emptyTrash();
  expect(driveFiles.size).toBe(0);
  expect((await files.readBinary(`${BOOK}/My Book.epub`))!.byteLength).toBe(6);
});

test('another Microsoft account does not make the books count as deleted', async () => {
  active = 'onedrive';
  const files = create();
  await files.writeBinary(`${BOOK}/My Book.epub`, bytes(5));
  oneDriveFiles.clear();
  microsoftAccount = 'work@company.example';
  await expect(files.readBinary(`${BOOK}/My Book.epub`)).rejects.toMatchObject({ code: 'NETWORK' });
  expect(await files.head(`${BOOK}/My Book.epub`)).not.toBeNull();
});
