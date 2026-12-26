import type { CategoryId, Lang } from './types';
import { CATEGORY_IDS, UPSTREAM_BASE_PATH } from './types';

export interface CatalogEntry {
  id: string;
  title: string;
  lang: Lang;
  category: CategoryId;
  /** Path relative to the language directory, e.g. "mainline/101-....md" */
  relativePath: string;
  /** Full path inside the repository. */
  sourcePath: string;
  order: number;
  declaredEpisodes: number;
  declaredTrails: number;
}

const CATEGORY_PATTERNS: Array<{ category: CategoryId; pattern: RegExp }> = [
  { category: 'trails', pattern: /小径|小徑|trail|トレイル|트레일|standalone|独立|獨立/i },
  { category: 'mainline', pattern: /主线|主線|main\s*story|メインストーリー|메인\s*스토리/i },
  { category: 'activity', pattern: /活动|活動|event\s*story|イベントストーリー|이벤트\s*스토리/i },
  { category: 'character', pattern: /角色|character\s*story|キャラクターストーリー|캐릭터\s*스토리/i },
  { category: 'anecdote', pattern: /轶事|軼事|anecdote|エピソード|일화/i },
  { category: 'other', pattern: /其他|other\s*stor|other\b|その他|기타/i },
];

export function detectCategory(sectionHeading: string, sectionIndex: number): CategoryId {
  const heading = sectionHeading.replace(/\s*\(\d+\)\s*$/, '').trim();
  for (const { category, pattern } of CATEGORY_PATTERNS) {
    if (pattern.test(heading)) return category;
  }
  return CATEGORY_IDS[Math.min(sectionIndex, CATEGORY_IDS.length - 1)];
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function parseIntLoose(value: string): number {
  const digits = value.replace(/[^\d]/g, '');
  return digits ? Number.parseInt(digits, 10) : 0;
}

function parseEntryTitle(linkText: string, fallbackId: string, fallbackTitle: string): { id: string; title: string } {
  const text = linkText.replace(/\s+/g, ' ').trim();
  const matched = text.match(/^([0-9]+)\s*[·•]\s*(.+)$/);
  if (matched) return { id: matched[1], title: matched[2].trim() };
  return { id: fallbackId, title: text || fallbackTitle };
}

function normalizeHref(href: string): string | null {
  let path = safeDecode(href.split('#')[0]).replace(/\\/g, '/').trim();
  if (!path || /^[a-z]+:\/\//i.test(path) || path.startsWith('#')) return null;
  // Links in language READMEs are relative to the language directory.
  path = path.replace(/^\.\//, '');
  if (path.includes(`${UPSTREAM_BASE_PATH}/`)) {
    path = path.slice(path.indexOf(`${UPSTREAM_BASE_PATH}/`) + UPSTREAM_BASE_PATH.length + 1);
  }
  if (path.startsWith('../') || path.startsWith('/')) return null;
  return path;
}

/**
 * Parse a language README. Sections map to the six archive categories, and each
 * list item becomes one chapter entry. Unknown sections fall back to the known
 * section order so the reader keeps working if upstream renames a heading.
 */
export function parseLanguageReadme(readme: string, lang: Lang): CatalogEntry[] {
  const lines = readme.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  const entries: CatalogEntry[] = [];
  let sectionHeading = '';
  let sectionIndex = -1;
  let category: CategoryId = CATEGORY_IDS[0];
  let order = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    const heading = trimmed.match(/^##\s+(.+?)\s*$/);
    if (heading) {
      sectionHeading = heading[1];
      sectionIndex++;
      category = detectCategory(sectionHeading, sectionIndex);
      continue;
    }
    const item = trimmed.match(/^-\s+\[([^\]]+)\]\(([^)]+)\)(?:\s+[—–-]\s*(.+?))?\s*$/);
    if (!item) continue;
    const relativePath = normalizeHref(item[2]);
    if (!relativePath || !relativePath.toLowerCase().endsWith('.md')) continue;
    if (relativePath.toLowerCase() === 'readme.md') continue;
    const counts = (item[3] ?? '').match(/(\d[\d,]*)\s*[·•]\s*(\d[\d,]*)/);
    const fileBase = relativePath.split('/').pop() ?? '';
    const fileTitle = fileBase.replace(/\.md$/i, '');
    const fileMatched = fileTitle.match(/^([^-]+)-(.*)$/);
    const fallbackId = fileMatched ? fileMatched[1] : '';
    const fallbackTitle = fileMatched ? fileMatched[2] : fileTitle;
    const parsedTitle = parseEntryTitle(item[1], fallbackId, fallbackTitle);
    entries.push({
      id: parsedTitle.id,
      title: parsedTitle.title,
      lang,
      category,
      relativePath,
      sourcePath: `${UPSTREAM_BASE_PATH}/${lang}/${relativePath}`,
      order: order++,
      declaredEpisodes: counts ? parseIntLoose(counts[1]) : 0,
      declaredTrails: counts ? parseIntLoose(counts[2]) : 0,
    });
  }
  return entries;
}

/** Fallback when README parsing fails: build a catalog from the repository tree. */
export function fallbackCatalogFromPaths(lang: Lang, paths: string[]): CatalogEntry[] {
  const entries: CatalogEntry[] = [];
  const prefix = `${UPSTREAM_BASE_PATH}/${lang}/`;
  let order = 0;
  for (const fullPath of paths) {
    if (!fullPath.startsWith(prefix) || !fullPath.toLowerCase().endsWith('.md')) continue;
    const relativePath = fullPath.slice(prefix.length);
    if (relativePath.toLowerCase() === 'readme.md') continue;
    const parts = relativePath.split('/');
    if (parts.length < 2) continue;
    const dir = parts[0] as CategoryId;
    if (!CATEGORY_IDS.includes(dir)) continue;
    const fileBase = parts[parts.length - 1].replace(/\.md$/i, '');
    const matched = fileBase.match(/^([^-]+)-(.*)$/);
    entries.push({
      id: matched ? matched[1] : fileBase,
      title: matched ? matched[2] : fileBase,
      lang,
      category: dir,
      relativePath,
      sourcePath: fullPath,
      order: order++,
      declaredEpisodes: 0,
      declaredTrails: 0,
    });
  }
  return entries;
}

/**
 * Merge README metadata with the actual tree files. Files that exist upstream
 * but are not yet listed in the README are still included, while stale README
 * entries pointing at missing files are dropped.
 */
export function reconcileCatalog(entries: CatalogEntry[], treePaths: string[], lang: Lang): CatalogEntry[] {
  const prefix = `${UPSTREAM_BASE_PATH}/${lang}/`;
  const treeSet = new Set(treePaths);
  const byPath = new Map<string, CatalogEntry>();
  const result: CatalogEntry[] = [];
  for (const entry of entries) {
    if (treeSet.size > 0 && !treeSet.has(entry.sourcePath)) continue;
    if (byPath.has(entry.sourcePath)) continue;
    byPath.set(entry.sourcePath, entry);
    result.push({ ...entry });
  }
  const extra = fallbackCatalogFromPaths(lang, treePaths).filter((entry) => !byPath.has(entry.sourcePath));
  result.push(...extra);
  result.forEach((entry, index) => {
    entry.order = index;
  });
  return result;
}

export function chapterIdFromPath(path: string): string {
  const file = path.split('/').pop() ?? path;
  return file.replace(/\.md$/i, '').split('-')[0];
}
