export type Lang = 'zh-CN' | 'zh-TW' | 'en' | 'ja' | 'ko';

export const LANGS: Lang[] = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko'];

export const LANGUAGE_INFO: Record<
  Lang,
  { label: string; native: string; short: string; htmlLang: string; dir: 'ltr' }
> = {
  'zh-CN': { label: '简体中文', native: '简体中文', short: '简中', htmlLang: 'zh-CN', dir: 'ltr' },
  'zh-TW': { label: '繁體中文', native: '繁體中文', short: '繁中', htmlLang: 'zh-TW', dir: 'ltr' },
  en: { label: 'English', native: 'English', short: 'EN', htmlLang: 'en', dir: 'ltr' },
  ja: { label: '日本語', native: '日本語', short: '日本語', htmlLang: 'ja', dir: 'ltr' },
  ko: { label: '한국어', native: '한국어', short: '한국어', htmlLang: 'ko', dir: 'ltr' },
};

export type CategoryId = 'mainline' | 'activity' | 'character' | 'anecdote' | 'other' | 'trails';

export const CATEGORY_IDS: CategoryId[] = [
  'mainline',
  'activity',
  'character',
  'anecdote',
  'other',
  'trails',
];

export const CATEGORY_INFO: Record<
  CategoryId,
  { label: string; en: string; numeral: string; mark: string }
> = {
  mainline: { label: '主线', en: 'Main Story', numeral: 'I', mark: '◈' },
  activity: { label: '活动剧情', en: 'Event Story', numeral: 'II', mark: '✶' },
  character: { label: '角色剧情', en: 'Character Story', numeral: 'III', mark: '❖' },
  anecdote: { label: '轶事', en: 'Anecdotes', numeral: 'IV', mark: '☾' },
  other: { label: '其他剧情', en: 'Other Stories', numeral: 'V', mark: '✧' },
  trails: { label: '独立小径', en: 'Standalone Trails', numeral: 'VI', mark: '⌁' },
};

export interface SourceConfig {
  owner: string;
  repo: string;
  branch: string;
  apiBase: string;
  /** Optional custom raw-file URL template. Placeholders: {owner} {repo} {ref} {path} */
  mirrorTemplate: string;
  token: string;
  autoCheck: boolean;
  checkIntervalMinutes: number;
}

export const DEFAULT_SOURCE: SourceConfig = {
  owner: 'Ayanami0312',
  repo: 'Reverse1999-Story-Compendium',
  /** Our copy of upstream with one way of writing bold, italics and names; made by the repository's own workflow. */
  branch: 'unified',
  apiBase: 'https://api.github.com',
  mirrorTemplate: '',
  token: '',
  autoCheck: true,
  checkIntervalMinutes: 30,
};

export const UPSTREAM_BASE_PATH = 'readable/story_reader_linked';

export interface CommitInfo {
  sha: string;
  message: string;
  author: string;
  date: string;
  url: string;
}

export interface ChapterMeta {
  id: string;
  title: string;
  lang: Lang;
  category: CategoryId;
  /** Global order inside the pack, preserving upstream README ordering. */
  order: number;
  sourcePath: string;
  sourceBlobSha: string;
  declaredEpisodes: number;
  declaredTrails: number;
  synopsis: string;
  charCount: number;
}

export interface PackManifest {
  schema: 1;
  language: Lang;
  source: {
    owner: string;
    repo: string;
    branch: string;
  };
  commit: CommitInfo;
  fetchedAt: string;
  origin: 'seed' | 'github' | 'local';
  readmePath: string;
  chapters: ChapterMeta[];
  /** Upstream source path -> git blob sha (or local content sha). */
  files: Record<string, string>;
  lastAdded?: string[];
}

export interface StoredChapter {
  key: string;
  lang: Lang;
  chapterId: string;
  meta: ChapterMeta;
  markdown: string;
  pulledAt: string;
}

export interface SearchEpisodeRecord {
  id: string;
  title: string;
  text: string;
}

export interface SearchRecord {
  key: string;
  lang: Lang;
  chapterId: string;
  title: string;
  category: CategoryId;
  synopsis: string;
  text: string;
  episodes: SearchEpisodeRecord[];
}

export interface ProgressRecord {
  key: string;
  lang: Lang;
  chapterId: string;
  chapterTitle: string;
  category: CategoryId;
  percent: number;
  episodeId: string | null;
  episodeIndex: number;
  blockIndex: number | null;
  finished: boolean;
  favorite: boolean;
  updatedAt: number;
}

export interface BookmarkRecord {
  id: string;
  chapterKey: string;
  lang: Lang;
  chapterId: string;
  chapterTitle: string;
  category: CategoryId;
  episodeId: string;
  episodeIndex: number;
  episodeTitle: string;
  blockIndex: number | null;
  excerpt: string;
  createdAt: number;
}

export interface LocalImportFile {
  path: string;
  text: string;
}

export interface CheckResult {
  lang: Lang;
  hasUpdate: boolean;
  localCommit: CommitInfo | null;
  remoteCommit: CommitInfo;
  added: string[];
  updated: string[];
  removed: string[];
  changeDetails?: {
    added: ChangeItem[];
    updated: ChangeItem[];
    removed: ChangeItem[];
  };
  checkedAt: number;
}

export interface ChangeItem {
  id: string;
  title: string;
  category: CategoryId;
}

export interface SeedIndexEntry {
  file: string;
  bytes: number;
  rawBytes: number;
  chapters: number;
  episodes: number;
  trails: number;
  label: string;
  commitSha: string;
  generatedAt: string;
}

export interface SeedIndex {
  schema: 1;
  repo: string;
  commitSha: string;
  commitDate: string;
  generatedAt: string;
  seeds: Partial<Record<Lang, SeedIndexEntry>>;
}

export interface PullProgress {
  phase: 'commit' | 'tree' | 'readme' | 'download' | 'convert' | 'save' | 'done';
  current: number;
  total: number;
  label: string;
  detail?: string;
}

export interface PullResult {
  manifest: PackManifest;
  added: string[];
  updated: string[];
  removed: string[];
  converted: number;
  reused: number;
}

export interface SeedFile {
  schema: 1;
  manifest: PackManifest;
  chapters: Array<{ meta: ChapterMeta; markdown: string }>;
}

export type BlockType =
  | 'dialogue'
  | 'paragraph'
  | 'quote'
  | 'option'
  | 'titlecard'
  | 'note'
  | 'heading'
  | 'list'
  | 'meta'
  | 'rule';

export interface BaseBlock {
  type: BlockType;
}

export interface DialogueBlock extends BaseBlock {
  type: 'dialogue';
  speaker: string;
  text: string;
  /** Picture of the speaker, known once the volume is opened for reading (faces.ts). */
  face?: string;
}

export interface ParagraphBlock extends BaseBlock {
  type: 'paragraph';
  text: string;
}

export interface QuoteBlock extends BaseBlock {
  type: 'quote';
  text: string;
  label?: string;
}

export interface LabelBlock extends BaseBlock {
  type: 'option' | 'titlecard' | 'note';
  label: string;
  text: string;
}

export interface HeadingBlock extends BaseBlock {
  type: 'heading';
  level: number;
  text: string;
}

export interface ListBlock extends BaseBlock {
  type: 'list';
  ordered: boolean;
  items: string[];
}

export interface MetaBlock extends BaseBlock {
  type: 'meta';
  label: string;
  value: string;
}

export interface RuleBlock extends BaseBlock {
  type: 'rule';
}

export type StoryBlock =
  | DialogueBlock
  | ParagraphBlock
  | QuoteBlock
  | LabelBlock
  | HeadingBlock
  | ListBlock
  | MetaBlock
  | RuleBlock;

export interface TrailDoc {
  id: string;
  title: string;
  heading: string;
  blocks: StoryBlock[];
  meta: Array<{ label: string; value: string }>;
}

export interface EpisodeDoc {
  id: string;
  title: string;
  heading: string;
  blocks: StoryBlock[];
  trails: TrailDoc[];
}

export interface ParsedChapter {
  synopsis: string[];
  episodes: EpisodeDoc[];
  trailCount: number;
}
