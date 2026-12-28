import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { chapterKey } from './converter';
import type {
  BookmarkRecord,
  ChapterMeta,
  Lang,
  PackManifest,
  ProgressRecord,
  SearchRecord,
  StoredChapter,
} from './types';

interface StormDB extends DBSchema {
  packs: {
    key: string;
    value: PackManifest;
  };
  chapters: {
    key: string;
    value: StoredChapter;
    indexes: { 'by-lang': string };
  };
  search: {
    key: string;
    value: SearchRecord;
    indexes: { 'by-lang': string };
  };
  progress: {
    key: string;
    value: ProgressRecord;
    indexes: { 'by-updated': number; 'by-lang': string };
  };
  bookmarks: {
    key: string;
    value: BookmarkRecord;
    indexes: { 'by-chapter': string; 'by-created': number };
  };
}

const DB_NAME = 'storm-archive';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<StormDB>> | null = null;

export function progressKey(lang: Lang, chapterId: string): string {
  return chapterKey(lang, chapterId);
}

export function getDb(): Promise<IDBPDatabase<StormDB>> {
  if (!dbPromise) {
    dbPromise = openDB<StormDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('packs')) {
          db.createObjectStore('packs', { keyPath: 'language' });
        }
        if (!db.objectStoreNames.contains('chapters')) {
          const chapters = db.createObjectStore('chapters', { keyPath: 'key' });
          chapters.createIndex('by-lang', 'lang');
        }
        if (!db.objectStoreNames.contains('search')) {
          const search = db.createObjectStore('search', { keyPath: 'key' });
          search.createIndex('by-lang', 'lang');
        }
        if (!db.objectStoreNames.contains('progress')) {
          const progress = db.createObjectStore('progress', { keyPath: 'key' });
          progress.createIndex('by-updated', 'updatedAt');
          progress.createIndex('by-lang', 'lang');
        }
        if (!db.objectStoreNames.contains('bookmarks')) {
          const bookmarks = db.createObjectStore('bookmarks', { keyPath: 'id' });
          bookmarks.createIndex('by-chapter', 'chapterKey');
          bookmarks.createIndex('by-created', 'createdAt');
        }
      },
    });
  }
  return dbPromise;
}

export async function getAllPacks(): Promise<PackManifest[]> {
  const db = await getDb();
  return db.getAll('packs');
}

export async function getPack(lang: Lang): Promise<PackManifest | undefined> {
  const db = await getDb();
  return db.get('packs', lang);
}

export async function getChapter(lang: Lang, chapterId: string): Promise<StoredChapter | undefined> {
  const db = await getDb();
  return db.get('chapters', chapterKey(lang, chapterId));
}

export async function getChaptersForLang(lang: Lang): Promise<StoredChapter[]> {
  const db = await getDb();
  return db.getAllFromIndex('chapters', 'by-lang', lang);
}

export async function putPackBundle(
  manifest: PackManifest,
  chapters: StoredChapter[],
  searchRecords: SearchRecord[],
  removedChapterIds: string[] = [],
): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['packs', 'chapters', 'search'], 'readwrite');
  const chapterStore = tx.objectStore('chapters');
  const searchStore = tx.objectStore('search');
  const keys = new Set(chapters.map((chapter) => chapter.key));
  const removed = removedChapterIds.map((chapterId) => chapterKey(manifest.language, chapterId));
  await Promise.all([
    tx.objectStore('packs').put(manifest),
    ...chapters.map((chapter) => chapterStore.put(chapter)),
    ...searchRecords.filter((record) => keys.has(record.key)).map((record) => searchStore.put(record)),
    ...removed.flatMap((key) => [chapterStore.delete(key), searchStore.delete(key)]),
    tx.done,
  ]);
}

export async function deletePackData(lang: Lang): Promise<void> {
  const db = await getDb();
  const chapters = await db.getAllFromIndex('chapters', 'by-lang', lang);
  const bookmarks = await db.getAll('bookmarks');
  const tx = db.transaction(['packs', 'chapters', 'search', 'progress', 'bookmarks'], 'readwrite');
  await tx.objectStore('packs').delete(lang);
  const chapterStore = tx.objectStore('chapters');
  const searchStore = tx.objectStore('search');
  for (const chapter of chapters) {
    await chapterStore.delete(chapter.key);
    await searchStore.delete(chapter.key);
    await tx.objectStore('progress').delete(chapter.key);
  }
  for (const bookmark of bookmarks) {
    if (bookmark.lang === lang) await tx.objectStore('bookmarks').delete(bookmark.id);
  }
  await tx.done;
}

export async function saveSearchRecords(records: SearchRecord[]): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('search', 'readwrite');
  for (const record of records) await tx.store.put(record);
  await tx.done;
}

export async function getProgress(lang: Lang, chapterId: string): Promise<ProgressRecord | undefined> {
  const db = await getDb();
  return db.get('progress', progressKey(lang, chapterId));
}

export async function getAllProgress(): Promise<ProgressRecord[]> {
  const db = await getDb();
  const all = await db.getAll('progress');
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function putProgress(record: ProgressRecord): Promise<void> {
  const db = await getDb();
  await db.put('progress', record);
}

export async function patchProgress(
  lang: Lang,
  chapterId: string,
  patch: Partial<ProgressRecord>,
  fallback: Pick<ProgressRecord, 'chapterTitle' | 'category'>,
): Promise<ProgressRecord> {
  const db = await getDb();
  const key = progressKey(lang, chapterId);
  const previous = await db.get('progress', key);
  const next: ProgressRecord = {
    key,
    lang,
    chapterId,
    chapterTitle: previous?.chapterTitle ?? fallback.chapterTitle,
    category: previous?.category ?? fallback.category,
    percent: previous?.percent ?? 0,
    episodeId: previous?.episodeId ?? null,
    episodeIndex: previous?.episodeIndex ?? 0,
    blockIndex: previous?.blockIndex ?? null,
    finished: previous?.finished ?? false,
    favorite: previous?.favorite ?? false,
    updatedAt: Date.now(),
    ...patch,
  };
  await db.put('progress', next);
  return next;
}

export async function toggleFavorite(
  lang: Lang,
  chapterId: string,
  meta: Pick<ChapterMeta, 'title' | 'category'>,
): Promise<ProgressRecord> {
  const previous = await getProgress(lang, chapterId);
  const next: ProgressRecord = {
    key: progressKey(lang, chapterId),
    lang,
    chapterId,
    chapterTitle: meta.title,
    category: meta.category,
    percent: previous?.percent ?? 0,
    episodeId: previous?.episodeId ?? null,
    episodeIndex: previous?.episodeIndex ?? 0,
    blockIndex: previous?.blockIndex ?? null,
    finished: previous?.finished ?? false,
    favorite: !(previous?.favorite ?? false),
    updatedAt: Date.now(),
  };
  await putProgress(next);
  return next;
}

export async function getChapterBookmarks(lang: Lang, chapterId: string): Promise<BookmarkRecord[]> {
  const db = await getDb();
  const items = await db.getAllFromIndex('bookmarks', 'by-chapter', progressKey(lang, chapterId));
  return items.sort((a, b) => b.createdAt - a.createdAt);
}

export async function getAllBookmarks(): Promise<BookmarkRecord[]> {
  const db = await getDb();
  const items = await db.getAll('bookmarks');
  return items.sort((a, b) => b.createdAt - a.createdAt);
}

export async function addBookmark(
  input: Omit<BookmarkRecord, 'id' | 'createdAt'>,
): Promise<BookmarkRecord> {
  const db = await getDb();
  const record: BookmarkRecord = {
    ...input,
    id:
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    createdAt: Date.now(),
  };
  await db.put('bookmarks', record);
  return record;
}

export async function deleteBookmark(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('bookmarks', id);
}

export async function clearReaderData(): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['progress', 'bookmarks'], 'readwrite');
  await tx.objectStore('progress').clear();
  await tx.objectStore('bookmarks').clear();
  await tx.done;
}

export async function clearAllData(): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['packs', 'chapters', 'search', 'progress', 'bookmarks'], 'readwrite');
  await Promise.all([
    tx.objectStore('packs').clear(),
    tx.objectStore('chapters').clear(),
    tx.objectStore('search').clear(),
    tx.objectStore('progress').clear(),
    tx.objectStore('bookmarks').clear(),
  ]);
  await tx.done;
}

export async function countLocalData(): Promise<{
  packs: number;
  chapters: number;
  progress: number;
  bookmarks: number;
}> {
  const db = await getDb();
  const [packs, chapters, progress, bookmarks] = await Promise.all([
    db.count('packs'),
    db.count('chapters'),
    db.count('progress'),
    db.count('bookmarks'),
  ]);
  return { packs, chapters, progress, bookmarks };
}
