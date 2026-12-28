import { gunzipSync } from 'fflate';
import {
  fallbackCatalogFromPaths,
  parseLanguageReadme,
  reconcileCatalog,
  type CatalogEntry,
} from './catalog';
import {
  buildCleanChapter,
  chapterKey,
  countReadableChars,
  htmlToMarkdown,
  makeSearchRecord,
  parseCleanMarkdown,
  parsedChapterToPlainText,
} from './converter';
import { getChapter, getChaptersForLang, getPack, putPackBundle } from './db';
import {
  commitWebUrl,
  fetchLatestCommit,
  fetchTree,
  fetchUpstreamFile,
  GithubError,
  type GitTree,
  type TreeEntry,
} from './github';
import { gitBlobSha1FromText } from './hash';
import type {
  ChapterMeta,
  CheckResult,
  CommitInfo,
  Lang,
  PackManifest,
  PullProgress,
  PullResult,
  SearchRecord,
  SeedFile,
  SeedIndex,
  SourceConfig,
  StoredChapter,
} from './types';
import { UPSTREAM_BASE_PATH } from './types';

export const languagePrefix = (lang: Lang) => `${UPSTREAM_BASE_PATH}/${lang}/`;
export const languageReadmePath = (lang: Lang) => `${languagePrefix(lang)}README.md`;

export interface RawLocalFile {
  path: string;
  text: string;
}

/** A worker has no page of its own to start from, so it is given `base`. */
function assetUrl(path: string, base = typeof document !== 'undefined' ? document.baseURI : 'http://localhost/'): string {
  return new URL(path, base).toString();
}

/* ------------------------------------------------------------------ */
/* Built-in seed packs                                                 */
/* ------------------------------------------------------------------ */

export async function fetchSeedIndex(options: { signal?: AbortSignal } = {}): Promise<SeedIndex | null> {
  try {
    const response = await fetch(assetUrl('seed/index.json'), { signal: options.signal, cache: 'no-cache' });
    if (!response.ok) return null;
    const data = (await response.json()) as SeedIndex;
    if (!data || data.schema !== 1 || !data.seeds) return null;
    return data;
  } catch {
    return null;
  }
}

export async function fetchSeedFile(
  lang: Lang,
  index?: SeedIndex | null,
  options: { signal?: AbortSignal; base?: string } = {},
): Promise<SeedFile | null> {
  const seedIndex = index ?? (await fetchSeedIndex(options));
  const entry = seedIndex?.seeds?.[lang];
  if (!entry) return null;
  const candidates = [entry.file];
  if (entry.file.endsWith('.gz')) candidates.push(entry.file.slice(0, -3));
  let lastError: unknown = null;
  for (const file of candidates) {
    try {
      const response = await fetch(assetUrl(`seed/${file}`, options.base), { signal: options.signal });
      if (!response.ok) {
        lastError = new Error(`内置剧情包读取失败（${response.status}）`);
        continue;
      }
      const bytes = new Uint8Array(await response.arrayBuffer());
      let text: string;
      try {
        text = new TextDecoder('utf-8').decode(gunzipSync(bytes));
      } catch {
        // Some static hosts transparently decompress .gz files, and Android's
        // AAPT2 unpacks *.gz assets to raw JSON while dropping the .gz suffix.
        text = new TextDecoder('utf-8').decode(bytes);
      }
      const data = JSON.parse(text) as SeedFile;
      if (!data || data.schema !== 1 || !data.manifest || !Array.isArray(data.chapters)) {
        throw new Error('内置剧情包格式无效');
      }
      return data;
    } catch (error) {
      lastError = error;
      if (options.signal?.aborted) break;
    }
  }
  if (lastError instanceof Error) throw lastError;
  throw new Error('内置剧情包读取失败');
}

function seedToBundle(seed: SeedFile): {
  chapters: StoredChapter[];
  searchRecords: SearchRecord[];
} {
  const pulledAt = new Date().toISOString();
  const chapters: StoredChapter[] = seed.chapters.map(({ meta, markdown }) => ({
    key: chapterKey(meta.lang, meta.id),
    lang: meta.lang,
    chapterId: meta.id,
    meta,
    markdown,
    pulledAt,
  }));
  const searchRecords = seed.chapters.map(({ meta, markdown }) => {
    const parsed = parseCleanMarkdown(markdown);
    return makeSearchRecord(meta, markdown, parsed);
  });
  return { chapters, searchRecords };
}

export async function installSeedPack(
  lang: Lang,
  options: {
    force?: boolean;
    index?: SeedIndex | null;
    signal?: AbortSignal;
    base?: string;
    onProgress?: (progress: PullProgress) => void;
  } = {},
): Promise<PackManifest | null> {
  if (!options.force) {
    const existing = await getPack(lang);
    if (existing) return existing;
  }
  const index = options.index ?? (await fetchSeedIndex({ signal: options.signal }));
  if (!index?.seeds?.[lang]) return null;
  options.onProgress?.({ phase: 'download', current: 0, total: 1, label: '读取内置快照' });
  const seed = await fetchSeedFile(lang, index, { signal: options.signal, base: options.base });
  if (!seed) return null;
  const { chapters, searchRecords } = seedToBundle(seed);
  const manifest: PackManifest = {
    ...seed.manifest,
    schema: 1,
    language: lang,
    source: { ...seed.manifest.source },
    fetchedAt: new Date().toISOString(),
    origin: 'seed',
    lastAdded: [],
  };
  const previous = await getPack(lang);
  const newIds = new Set(manifest.chapters.map((chapter) => chapter.id));
  const removed = (previous?.chapters ?? [])
    .map((chapter) => chapter.id)
    .filter((id) => !newIds.has(id));
  await putPackBundle(manifest, chapters, searchRecords, removed);
  options.onProgress?.({ phase: 'done', current: 1, total: 1, label: '内置快照已就绪' });
  return manifest;
}

/* ------------------------------------------------------------------ */
/* GitHub tree helpers                                                 */
/* ------------------------------------------------------------------ */

async function getLanguageTreeEntries(
  source: SourceConfig,
  tree: GitTree,
  lang: Lang,
  signal?: AbortSignal,
): Promise<TreeEntry[]> {
  const prefix = languagePrefix(lang);
  const filterEntries = (entries: TreeEntry[], basePrefix: string) =>
    entries.filter(
      (entry) =>
        entry.type === 'blob' &&
        entry.path.startsWith(basePrefix) &&
        entry.path.toLowerCase().endsWith('.md'),
    );
  let entries = filterEntries(tree.entries, prefix);
  if (entries.length > 0 || !tree.truncated) return entries;

  // If GitHub truncated the recursive tree, descend into the language folder explicitly.
  const prefixNoSlash = prefix.replace(/\/$/, '');
  const dir = tree.entries.find((entry) => entry.type === 'tree' && entry.path === prefixNoSlash);
  if (!dir) {
    throw new GithubError('invalid-response', '上游仓库目录过大且未找到该语言的目录节点');
  }
  const subTree = await fetchTree(source, dir.sha, { signal });
  entries = filterEntries(subTree.entries, '').map((entry) => ({
    ...entry,
    path: `${prefixNoSlash}/${entry.path}`,
  }));
  return entries;
}

interface RemoteCatalog {
  entries: CatalogEntry[];
  treeByPath: Map<string, TreeEntry>;
  readmeSha: string;
  usedFallback: boolean;
}

async function loadRemoteCatalog(
  source: SourceConfig,
  lang: Lang,
  tree: GitTree,
  commitSha: string,
  signal?: AbortSignal,
): Promise<RemoteCatalog> {
  const allEntries = await getLanguageTreeEntries(source, tree, lang, signal);
  const treeByPath = new Map(allEntries.map((entry) => [entry.path, entry]));
  const readmePath = languageReadmePath(lang);
  const readmeEntry = allEntries.find((entry) => entry.path === readmePath);
  const paths = allEntries.map((entry) => entry.path);
  const fallback = fallbackCatalogFromPaths(lang, paths);

  let readmeText: string | null = null;
  let readmeError: unknown = null;
  try {
    readmeText = await fetchUpstreamFile(source, readmePath, commitSha, { signal });
  } catch (error) {
    readmeError = error;
  }

  let parsed: CatalogEntry[] = [];
  let usedFallback = false;
  if (readmeText !== null) {
    parsed = parseLanguageReadme(readmeText, lang);
    if (parsed.length === 0) {
      usedFallback = true;
      parsed = fallback;
    }
  } else if (fallback.length > 0) {
    usedFallback = true;
    parsed = fallback;
  } else {
    throw readmeError ?? new Error(`未能读取 ${lang} 语言目录`);
  }

  const entries = reconcileCatalog(parsed, paths, lang).filter((entry) => treeByPath.has(entry.sourcePath));
  if (entries.length === 0) {
    throw new Error(`上游仓库的 ${lang} 目录中没有可用的剧情文件`);
  }
  return {
    entries,
    treeByPath,
    readmeSha: readmeEntry?.sha ?? gitBlobSha1FromText(readmeText ?? ''),
    usedFallback,
  };
}

function validateSource(source: SourceConfig): void {
  if (!source.owner.trim() || !source.repo.trim() || !source.branch.trim()) {
    throw new Error('数据源设置不完整：请填写仓库所有者、仓库名与分支');
  }
}

function sameRepository(source: SourceConfig, manifest: PackManifest | null | undefined): boolean {
  return Boolean(
    manifest &&
      manifest.source.owner === source.owner &&
      manifest.source.repo === source.repo &&
      manifest.source.branch === source.branch,
  );
}

/* ------------------------------------------------------------------ */
/* Update checks                                                       */
/* ------------------------------------------------------------------ */

function compareCatalog(
  remote: RemoteCatalog,
  remoteSha: string,
  local: PackManifest | null | undefined,
): {
  added: string[];
  updated: string[];
  removed: string[];
  changeDetails: NonNullable<CheckResult['changeDetails']>;
} {
  const remoteById = new Map(remote.entries.map((entry) => [entry.id, entry]));
  const toChangeItem = (entry: CatalogEntry) => ({
    id: entry.id,
    title: entry.title,
    category: entry.category,
  });
  if (!local) {
    const changeDetails = {
      added: remote.entries.map(toChangeItem),
      updated: [],
      removed: [],
    };
    return {
      added: remote.entries.map((entry) => entry.id),
      updated: [],
      removed: [],
      changeDetails,
    };
  }
  const localById = new Map(local.chapters.map((chapter) => [chapter.id, chapter]));
  const remoteIds = new Set(remote.entries.map((entry) => entry.id));
  const added: string[] = [];
  const updated: string[] = [];
  const addedDetails: NonNullable<CheckResult['changeDetails']>['added'] = [];
  const updatedDetails: NonNullable<CheckResult['changeDetails']>['updated'] = [];
  for (const entry of remote.entries) {
    const old = localById.get(entry.id);
    if (!old) {
      added.push(entry.id);
      addedDetails.push(toChangeItem(entry));
      continue;
    }
    const oldSha = local.files[entry.sourcePath] ?? old.sourceBlobSha;
    const newSha = remote.treeByPath.get(entry.sourcePath)?.sha;
    if (
      oldSha !== newSha ||
      old.title !== entry.title ||
      old.category !== entry.category ||
      old.order !== entry.order
    ) {
      updated.push(entry.id);
      updatedDetails.push(toChangeItem(entry));
    }
  }
  const removedChapters = local.chapters
    .filter((chapter) => !remoteIds.has(chapter.id))
    .map((chapter) => chapter.id);
  const removedDetails = local.chapters
    .filter((chapter) => !remoteIds.has(chapter.id))
    .map((chapter) => ({ id: chapter.id, title: chapter.title, category: chapter.category }));
  return {
    added,
    updated,
    removed: removedChapters,
    changeDetails: { added: addedDetails, updated: updatedDetails, removed: removedDetails },
  };
}

export async function checkLanguageUpdate(
  lang: Lang,
  source: SourceConfig,
  local: PackManifest | undefined | null,
  options: { signal?: AbortSignal } = {},
): Promise<CheckResult> {
  validateSource(source);
  const remoteCommit = await fetchLatestCommit(source, { signal: options.signal });
  const localCommit = local?.commit ?? null;
  const sameCommit = local?.commit.sha === remoteCommit.sha;
  if (sameCommit && sameRepository(source, local)) {
    return {
      lang,
      hasUpdate: false,
      localCommit,
      remoteCommit,
      added: [],
      updated: [],
      removed: [],
      checkedAt: Date.now(),
    };
  }

  const tree = await fetchTree(source, remoteCommit.sha, { signal: options.signal });
  const remote = await loadRemoteCatalog(source, lang, tree, remoteCommit.sha, options.signal);
  const { added, updated, removed, changeDetails } = compareCatalog(remote, remoteCommit.sha, local);
  const hasUpdate =
    !local ||
    !sameCommit ||
    !sameRepository(source, local) ||
    added.length > 0 ||
    updated.length > 0 ||
    removed.length > 0;
  return {
    lang,
    hasUpdate,
    localCommit,
    remoteCommit,
    added,
    updated,
    removed,
    changeDetails,
    checkedAt: Date.now(),
  };
}

/* ------------------------------------------------------------------ */
/* Pull + convert                                                      */
/* ------------------------------------------------------------------ */

interface ConversionOutput {
  markdown: string;
  parsed: ReturnType<typeof parseCleanMarkdown>;
}

interface DownloadResult {
  entry: CatalogEntry;
  sha: string;
  conversion: ConversionOutput;
}

async function runPool<T, R>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
  signal?: AbortSignal,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;
  let firstError: unknown = null;
  const run = async () => {
    while (firstError === null) {
      if (signal?.aborted) throw new GithubError('abort', '请求已取消');
      const current = nextIndex++;
      if (current >= items.length) return;
      try {
        results[current] = await worker(items[current], current);
      } catch (error) {
        firstError = error;
        throw error;
      }
    }
  };
  const workers = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, () => run());
  const settled = await Promise.allSettled(workers);
  const rejected = settled.find((item): item is PromiseRejectedResult => item.status === 'rejected');
  if (rejected) throw rejected.reason ?? firstError;
  if (firstError) throw firstError;
  return results;
}

export async function pullLanguagePack(
  lang: Lang,
  source: SourceConfig,
  options: {
    signal?: AbortSignal;
    onProgress?: (progress: PullProgress) => void;
    remoteCommit?: CommitInfo;
    tree?: GitTree;
    local?: PackManifest | null;
  } = {},
): Promise<PullResult> {
  validateSource(source);
  const report = (progress: PullProgress) => options.onProgress?.(progress);
  const local = options.local !== undefined ? options.local : await getPack(lang);
  let remoteCommit = options.remoteCommit;
  if (!remoteCommit) {
    report({ phase: 'commit', current: 0, total: 1, label: '读取上游提交' });
    remoteCommit = await fetchLatestCommit(source, { signal: options.signal });
  }
  let tree = options.tree;
  if (!tree) {
    report({ phase: 'tree', current: 0, total: 1, label: '核对目录', detail: remoteCommit.sha.slice(0, 10) });
    tree = await fetchTree(source, remoteCommit.sha, { signal: options.signal });
  }
  report({ phase: 'readme', current: 0, total: 1, label: '读取总目录' });
  const remote = await loadRemoteCatalog(source, lang, tree, remoteCommit.sha, options.signal);
  const { entries, treeByPath, readmeSha } = remote;
  const previousById = new Map((local?.chapters ?? []).map((chapter) => [chapter.id, chapter]));
  const removed = (local?.chapters ?? [])
    .map((chapter) => chapter.id)
    .filter((id) => !entries.some((entry) => entry.id === id));
  const added = entries.filter((entry) => !previousById.has(entry.id)).map((entry) => entry.id);

  interface PlanItem {
    entry: CatalogEntry;
    sha: string;
    old?: ChapterMeta;
    fileChanged: boolean;
    metaChanged: boolean;
    download: boolean;
  }
  const plan: PlanItem[] = entries.map((entry) => {
    const old = previousById.get(entry.id);
    const sha = treeByPath.get(entry.sourcePath)?.sha ?? '';
    const oldSha = local?.files[entry.sourcePath] ?? old?.sourceBlobSha;
    const fileChanged = !old || oldSha !== sha;
    const metaChanged = Boolean(
      old && (old.title !== entry.title || old.category !== entry.category || old.order !== entry.order),
    );
    return {
      entry,
      sha,
      old,
      fileChanged,
      metaChanged,
      download: fileChanged,
    };
  });

  const downloadPlan = plan.filter((item) => item.download);
  const totalWork = downloadPlan.length;
  let completed = 0;
  report({
    phase: 'download',
    current: 0,
    total: totalWork,
    label: totalWork ? `准备取回 ${totalWork} 卷` : '核对本地内容',
  });

  const downloadResults = new Map<string, DownloadResult>();
  if (downloadPlan.length > 0) {
    await runPool(
      downloadPlan,
      5,
      async (item) => {
        if (options.signal?.aborted) throw new GithubError('abort', '请求已取消');
        const raw = await fetchUpstreamFile(source, item.entry.sourcePath, remoteCommit!.sha, {
          signal: options.signal,
        });
        const conversion = buildCleanChapter(raw, {
          id: item.entry.id,
          title: item.entry.title,
          lang,
          category: item.entry.category,
          owner: source.owner,
          repo: source.repo,
          branch: source.branch,
          blobSha: item.sha,
          relativePath: item.entry.relativePath,
        });
        downloadResults.set(item.entry.id, {
          entry: item.entry,
          sha: item.sha,
          conversion: { markdown: conversion.markdown, parsed: parseCleanMarkdown(conversion.markdown) },
        });
        completed++;
        report({
          phase: 'download',
          current: completed,
          total: totalWork,
          label: `取回《${item.entry.title}》`,
          detail: item.entry.relativePath,
        });
        return item.entry.id;
      },
      options.signal,
    );
  }

  report({ phase: 'convert', current: 0, total: 1, label: '整理章节与检索索引' });

  const fetchedAt = new Date().toISOString();
  const newChapters: ChapterMeta[] = [];
  const writeChapters: StoredChapter[] = [];
  const writeSearch: SearchRecord[] = [];
  const files: Record<string, string> = { [languageReadmePath(lang)]: readmeSha };
  let converted = 0;
  let reused = 0;

  for (const item of plan) {
    const { entry, old, sha } = item;
    files[entry.sourcePath] = sha;
    if (item.download) {
      const result = downloadResults.get(entry.id);
      if (!result) throw new Error(`章节 ${entry.id} 的下载结果丢失`);
      const { parsed, markdown } = result.conversion;
      const plain = parsedChapterToPlainText(parsed);
      const meta: ChapterMeta = {
        id: entry.id,
        title: entry.title,
        lang,
        category: entry.category,
        order: entry.order,
        sourcePath: entry.sourcePath,
        sourceBlobSha: sha,
        declaredEpisodes: parsed.episodes.length,
        declaredTrails: parsed.trailCount,
        synopsis:
          parsed.synopsis.join('\n') ||
          parsed.episodes[0]?.blocks.find((block) => block.type === 'quote')?.text ||
          '',
        charCount: countReadableChars(plain),
      };
      newChapters.push(meta);
      const stored: StoredChapter = {
        key: chapterKey(lang, entry.id),
        lang,
        chapterId: entry.id,
        meta,
        markdown,
        pulledAt: fetchedAt,
      };
      writeChapters.push(stored);
      writeSearch.push(makeSearchRecord(meta, markdown, parsed));
      converted++;
    } else if (old && item.metaChanged) {
      const meta: ChapterMeta = {
        ...old,
        title: entry.title,
        category: entry.category,
        order: entry.order,
        sourcePath: entry.sourcePath,
        sourceBlobSha: sha,
      };
      newChapters.push(meta);
      const stored = await getChapter(lang, entry.id);
      if (!stored) {
        // IndexedDB is inconsistent with the manifest: fetch this chapter after all.
        throw new Error(`本地章节 ${entry.id} 缺失，请重新导入或再取回一次`);
      }
      const parsed = parseCleanMarkdown(stored.markdown);
      const updatedStored: StoredChapter = { ...stored, meta, pulledAt: fetchedAt };
      writeChapters.push(updatedStored);
      writeSearch.push(makeSearchRecord(meta, stored.markdown, parsed));
      reused++;
    } else if (old) {
      newChapters.push(old);
      reused++;
    } else {
      throw new Error(`章节 ${entry.id} 缺少源文件`);
    }
  }

  const manifest: PackManifest = {
    schema: 1,
    language: lang,
    source: { owner: source.owner, repo: source.repo, branch: source.branch },
    commit: remoteCommit,
    fetchedAt,
    origin: 'github',
    readmePath: languageReadmePath(lang),
    chapters: newChapters,
    files,
    lastAdded: local ? added : [],
  };
  report({ phase: 'save', current: 0, total: 1, label: '保存到本地' });
  await putPackBundle(manifest, writeChapters, writeSearch, removed);
  report({ phase: 'done', current: 1, total: 1, label: '已取回' });
  return {
    manifest,
    added,
    updated: plan.filter((item) => item.download && item.old).map((item) => item.entry.id),
    removed,
    converted,
    reused,
  };
}

/**
 * Up to build 4, bold and italics written as HTML tags were stored as they came. The reader
 * copes with that text; the search index and character counts have to be rebuilt once.
 */
export async function repairTaggedText(lang: Lang): Promise<PackManifest | null> {
  const before = await getPack(lang);
  if (!before) return null;
  const chapters: StoredChapter[] = [];
  const records: SearchRecord[] = [];
  for (const stored of await getChaptersForLang(lang)) {
    const markdown = htmlToMarkdown(stored.markdown);
    if (markdown === stored.markdown) continue;
    const parsed = parseCleanMarkdown(markdown);
    const meta: ChapterMeta = {
      ...stored.meta,
      synopsis: htmlToMarkdown(stored.meta.synopsis),
      charCount: countReadableChars(parsedChapterToPlainText(parsed)),
    };
    chapters.push({ ...stored, meta, markdown });
    records.push(makeSearchRecord(meta, markdown, parsed));
  }
  if (!chapters.length) return null;
  const pack = await getPack(lang);
  if (pack?.fetchedAt !== before.fetchedAt) return null; // updated meanwhile, and so already clean
  const fixed = new Map(chapters.map((chapter) => [chapter.chapterId, chapter.meta]));
  const manifest = { ...pack, chapters: pack.chapters.map((chapter) => fixed.get(chapter.id) ?? chapter) };
  await putPackBundle(manifest, chapters, records);
  return manifest;
}

/* ------------------------------------------------------------------ */
/* Local source-folder import                                          */
/* ------------------------------------------------------------------ */

function normalizeLocalPath(path: string): string {
  return path.replace(/\\/g, '/').replace(/^\.?\//, '').replace(/^\/+/, '');
}

export function extractLocalLanguageFiles(
  lang: Lang,
  files: RawLocalFile[],
): { readmeText: string; files: Map<string, string> } | null {
  const normalized = files.map((file) => ({ ...file, path: normalizeLocalPath(file.path) }));
  const readmeLower = `/${lang.toLowerCase()}/readme.md`;
  const readmeFile = normalized.find((file) => {
    const lower = `/${file.path.toLowerCase()}`;
    return lower.endsWith(readmeLower);
  });
  if (!readmeFile) return null;
  const match = readmeFile.path.match(new RegExp(`^(.*?)(?:^|/)${lang.replace('-', '\\-')}/README\\.md$`, 'i'));
  const basePrefix = match ? match[1] ?? '' : '';
  const langPrefix = `${basePrefix}${basePrefix && !basePrefix.endsWith('/') ? '/' : ''}${lang}/`;
  const map = new Map<string, string>();
  for (const file of normalized) {
    if (!file.path.startsWith(langPrefix)) continue;
    const relativePath = file.path.slice(langPrefix.length);
    if (!relativePath || relativePath.includes('..')) continue;
    map.set(relativePath, file.text);
  }
  const readmeText = map.get('README.md');
  if (!readmeText) return null;
  return { readmeText, files: map };
}

function localCommitInfo(source: SourceConfig): CommitInfo {
  const now = new Date().toISOString();
  return {
    sha: 'local',
    message: '本地源文件夹导入',
    author: '本地导入',
    date: now,
    url: commitWebUrl(source, ''),
  };
}

export async function importLocalSource(
  lang: Lang,
  source: SourceConfig,
  rawFiles: RawLocalFile[],
  options: { signal?: AbortSignal; onProgress?: (progress: PullProgress) => void } = {},
): Promise<PullResult> {
  const report = (progress: PullProgress) => options.onProgress?.(progress);
  const extracted = extractLocalLanguageFiles(lang, rawFiles);
  if (!extracted) {
    throw new Error(`未在所选文件夹中找到 ${lang}/README.md，请选择语言文件夹或仓库根目录`);
  }
  const relativePaths = Array.from(extracted.files.keys()).filter((path) => path.toLowerCase().endsWith('.md') && path !== 'README.md');
  const sourcePaths = relativePaths.map((relativePath) => `${languagePrefix(lang)}${relativePath}`);
  const entries = reconcileCatalog(
    parseLanguageReadme(extracted.readmeText, lang),
    [languageReadmePath(lang), ...sourcePaths],
    lang,
  ).filter((entry) => extracted.files.has(entry.relativePath));
  if (entries.length === 0) throw new Error('目录中没有可导入的剧情文件');

  const local = await getPack(lang);
  const previousById = new Map((local?.chapters ?? []).map((chapter) => [chapter.id, chapter]));
  const files: Record<string, string> = {
    [languageReadmePath(lang)]: gitBlobSha1FromText(extracted.readmeText),
  };
  const newChapters: ChapterMeta[] = [];
  const writeChapters: StoredChapter[] = [];
  const writeSearch: SearchRecord[] = [];
  const fetchedAt = new Date().toISOString();
  let completed = 0;
  report({ phase: 'download', current: 0, total: entries.length, label: '读取本地源文件' });

  for (const entry of entries) {
    if (options.signal?.aborted) throw new GithubError('abort', '操作已取消');
    const raw = extracted.files.get(entry.relativePath);
    if (raw === undefined) continue;
    const sha = gitBlobSha1FromText(raw);
    files[entry.sourcePath] = sha;
    const conversion = buildCleanChapter(raw, {
      id: entry.id,
      title: entry.title,
      lang,
      category: entry.category,
      owner: source.owner,
      repo: source.repo,
      branch: source.branch,
      blobSha: sha,
      relativePath: entry.relativePath,
    });
    const parsed = parseCleanMarkdown(conversion.markdown);
    const plain = parsedChapterToPlainText(parsed);
    const meta: ChapterMeta = {
      id: entry.id,
      title: entry.title,
      lang,
      category: entry.category,
      order: entry.order,
      sourcePath: entry.sourcePath,
      sourceBlobSha: sha,
      declaredEpisodes: parsed.episodes.length,
      declaredTrails: parsed.trailCount,
      synopsis: conversion.synopsis,
      charCount: countReadableChars(plain),
    };
    newChapters.push(meta);
    writeChapters.push({
      key: chapterKey(lang, entry.id),
      lang,
      chapterId: entry.id,
      meta,
      markdown: conversion.markdown,
      pulledAt: fetchedAt,
    });
    writeSearch.push(makeSearchRecord(meta, conversion.markdown, parsed));
    completed++;
    report({
      phase: 'download',
      current: completed,
      total: entries.length,
      label: `转换 ${entry.id} · ${entry.title}`,
      detail: entry.relativePath,
    });
  }

  const newIds = new Set(newChapters.map((chapter) => chapter.id));
  const added = newChapters.filter((chapter) => !previousById.has(chapter.id)).map((chapter) => chapter.id);
  const removed = (local?.chapters ?? [])
    .map((chapter) => chapter.id)
    .filter((id) => !newIds.has(id));
  const manifest: PackManifest = {
    schema: 1,
    language: lang,
    source: { owner: source.owner, repo: source.repo, branch: source.branch },
    commit: localCommitInfo(source),
    fetchedAt,
    origin: 'local',
    readmePath: languageReadmePath(lang),
    chapters: newChapters,
    files,
    lastAdded: local ? added : [],
  };
  report({ phase: 'save', current: 0, total: 1, label: '保存到本地' });
  await putPackBundle(manifest, writeChapters, writeSearch, removed);
  report({ phase: 'done', current: 1, total: 1, label: '已导入' });
  return {
    manifest,
    added,
    updated: [],
    removed,
    converted: newChapters.length,
    reused: 0,
  };
}

export { languagePrefix as packLanguagePrefix };
