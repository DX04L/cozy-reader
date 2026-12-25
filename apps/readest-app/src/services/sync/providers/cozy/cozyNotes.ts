// Keeps one readable Google document per book with its highlights and notes. It is a copy:
// the originals are in Firestore, and changes made in the document are overwritten.
import type { Firestore } from '@firebase/firestore/lite';
import * as CFI from 'foliate-js/epubcfi.js';
import i18n from '@/i18n/i18n';
import {
  FILES_ENDPOINT,
  FOLDER_MIME,
  listQuery,
  listUrl,
  mediaUpdateUrl,
  multipartUploadUrl,
} from '@/services/sync/providers/gdrive/driveRest';
import { parseRemotePayload } from '@/services/sync/file/wire';
import { buildBookConfigPath } from '@/services/sync/file/layout';
import { useLibraryStore } from '@/store/libraryStore';
import type { BookNote } from '@/types/book';
import { cozyDriveFetch, cozyDriveToken, isCozyDriveReady } from './cozyDrive';

type FirestoreSdk = typeof import('@firebase/firestore/lite');
type NotesRecord = {
  title: string;
  author: string;
  /** Identifies the notes the document should show. */
  version: string;
  pending: boolean;
  documentId?: string;
};

const FLUSH_MS = 15_000;
const GOOGLE_DOCUMENT = 'application/vnd.google-apps.document';
const FOLDERS = ['Cozy Reader', 'Notes'];

const byPosition = (a: BookNote, b: BookNote) => {
  try {
    return CFI.compare(a.cfi, b.cfi);
  } catch {
    return (a.createdAt ?? 0) - (b.createdAt ?? 0);
  }
};

export const readableNotes = (body: string | null): BookNote[] =>
  (parseRemotePayload(body)?.booknotes ?? [])
    .filter((note) => !note.deletedAt && !!(note.text?.trim() || note.note?.trim()))
    .sort(byPosition);

const versionOf = (notes: BookNote[]) =>
  JSON.stringify(notes.map(({ id, text, note, cfi }) => [id, text, note, cfi]))
    .split('')
    .reduce((hash, char) => Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0, 2166136261)
    .toString(36) + `-${notes.length}`;

const escapeHtml = (text: string) =>
  text
    .trim()
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/\r?\n/g, '<br>');

export const renderNotesDocument = (
  book: { hash: string; title: string; author: string },
  notes: BookNote[],
  origin: string,
) => {
  const _ = (key: string) => i18n.t(key);
  const blocks = notes.map((note) => {
    const url = `${origin}/reader/${book.hash}?${new URLSearchParams({ cfi: note.cfi })}`;
    const day = note.createdAt ? new Date(note.createdAt).toLocaleDateString(i18n.language) : '';
    return [
      note.text?.trim() ? `<blockquote>${escapeHtml(note.text)}</blockquote>` : '',
      note.note?.trim() ? `<p><b>${escapeHtml(note.note)}</b></p>` : '',
      `<p>${day} <a href="${escapeHtml(url)}">${escapeHtml(_('Open in Cozy Reader'))}</a></p><hr>`,
    ].join('');
  });
  return [
    '<html><head><meta charset="utf-8"></head><body>',
    `<h1>${escapeHtml(book.title)}</h1>`,
    book.author ? `<p>${escapeHtml(book.author)}</p>` : '',
    `<p><i>${escapeHtml(
      _('Cozy Reader updates this document. Changes made here are overwritten.'),
    )}</i></p><hr>`,
    ...blocks,
    '</body></html>',
  ].join('');
};

const request = async (url: string, method: string, type?: string, body?: string) => {
  const response = await cozyDriveFetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${await cozyDriveToken()}`,
      ...(type ? { 'Content-Type': type } : {}),
    },
    body,
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Google Drive ${method} failed: ${response.status}`);
  return (await response.json()) as { id: string; trashed?: boolean; files?: { id: string }[] };
};

const notesFolder = async () => {
  let parent = 'root';
  for (const name of FOLDERS) {
    const found = await request(listUrl(listQuery(name, parent)), 'GET');
    parent =
      found?.files?.[0]?.id ??
      (await request(
        FILES_ENDPOINT,
        'POST',
        'application/json',
        JSON.stringify({ name, mimeType: FOLDER_MIME, parents: [parent] }),
      ))!.id;
  }
  return parent;
};

const saveDocument = async (record: NotesRecord, html: string): Promise<string> => {
  if (record.documentId) {
    const url = mediaUpdateUrl(record.documentId).replace(/fields=[^&]*/, 'fields=id,trashed');
    const updated = await request(url, 'PATCH', 'text/html; charset=UTF-8', html);
    if (updated && !updated.trashed) return updated.id;
  }
  const boundary = `cozy-${crypto.randomUUID()}`;
  const metadata = {
    name: record.title,
    mimeType: GOOGLE_DOCUMENT,
    parents: [await notesFolder()],
  };
  const body = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    'Content-Type: text/html; charset=UTF-8',
    '',
    html,
    `--${boundary}--`,
    '',
  ].join('\r\n');
  const type = `multipart/related; boundary=${boundary}`;
  return (await request(multipartUploadUrl(), 'POST', type, body))!.id;
};

export function createCozyNotes(options: {
  sdk: FirestoreSdk;
  db: Firestore;
  uid: string;
  readText: (path: string) => Promise<string | null>;
}) {
  const { sdk, db, uid, readText } = options;
  const records = sdk.collection(db, 'users', uid, 'notes');
  const known = new Map<string, string>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let flushing: Promise<void> | null = null;

  const flushOnce = async () => {
    if (!isCozyDriveReady()) return;
    const waiting = await sdk.getDocs(sdk.query(records, sdk.where('pending', '==', true)));
    for (const { id: hash, ref, data } of waiting.docs.map((doc) => ({
      id: doc.id,
      ref: doc.ref,
      data: doc.data() as NotesRecord,
    }))) {
      const notes = readableNotes(await readText(buildBookConfigPath('/', hash)));
      const html = renderNotesDocument({ hash, ...data }, notes, window.location.origin);
      const documentId = await saveDocument(data, html);
      // Notes added meanwhile stay pending.
      const latest = (await sdk.getDoc(ref)).data() as NotesRecord | undefined;
      await sdk.updateDoc(ref, { documentId, pending: latest?.version !== data.version });
    }
  };
  const flush = () => {
    flushing ??= flushOnce().finally(() => {
      flushing = null;
    });
    return flushing;
  };

  return {
    flush,
    /** Notes which book's document is out of date; it is written a little later. */
    async configWritten(hash: string, body: string) {
      try {
        const notes = readableNotes(body);
        const version = versionOf(notes);
        if (known.get(hash) === version) return;
        const ref = sdk.doc(records, hash);
        const saved = (await sdk.getDoc(ref)).data() as NotesRecord | undefined;
        if (saved ? saved.version !== version : notes.length > 0) {
          const book = useLibraryStore.getState().library.find((item) => item.hash === hash);
          await sdk.setDoc(
            ref,
            {
              title: book?.title || saved?.title || hash,
              author: book?.author || saved?.author || '',
              version,
              pending: true,
            },
            { merge: true },
          );
        }
        known.set(hash, version);
        clearTimeout(timer);
        timer = setTimeout(() => {
          flush().catch((error) => console.warn('[cozy] notes document not saved', error));
        }, FLUSH_MS);
      } catch (error) {
        console.warn('[cozy] notes document not queued', error);
      }
    },
  };
}
