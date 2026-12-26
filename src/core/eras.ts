import type { ChapterMeta, PackManifest } from './types';

export interface Era {
  year: string;
  /** The line upstream prints next to the year, e.g. “剩下的就交给我吧。”. */
  line: string;
}

/** Main-story synopses start with "1929 · …"; other categories carry no year. */
export function eraOf(chapter: Pick<ChapterMeta, 'category' | 'synopsis'>): Era | null {
  if (chapter.category !== 'mainline') return null;
  const match = /^(\d{4})[^·\n]*·\s*([\s\S]*)$/.exec(chapter.synopsis);
  return match ? { year: match[1], line: match[2].trim() } : null;
}

export interface PosterPalette {
  bg: string;
  ink: string;
  hot: string;
  /** Tint this volume lends to the interface around it. */
  era: string;
}

const MAINLINE_ERA: Record<string, string> = {
  '301': '#d8743c',
  '101': '#a9a77c',
  '102': '#b04433',
  '103': '#4c9a96',
  '104': '#c69a3a',
  '105': '#8b9196',
  '310': '#6f8fb8',
  '106': '#c2a04a',
  '107': '#a9a8a2',
  '900001': '#b8503a',
  '108': '#4d9874',
  '109': '#a89f8c',
  '110': '#b9ae78',
  '111': '#bd8f4e',
  '112': '#c4a44c',
  '113': '#7f8fa0',
  '114': '#6f9480',
  '313': '#86a3a0',
};

/** English names of the main volumes, for shelves without the English pack. */
const MAINLINE_LATIN: Record<string, string> = {
  '301': 'This Is Tomorrow',
  '101': 'In Our Time',
  '102': 'Tender Is the Night',
  '103': 'Nouvelles et Textes pour Rien',
  '104': 'El Oro de los Tigres',
  '105': 'The Prisoner in the Cave',
  '310': 'The Star',
  '106': 'E lucevan le stelle',
  '107': 'Vereinsamt',
  '900001': 'To The New World',
  '108': 'Tristes Tropiques',
  '109': 'Folie et Déraison',
  '110': 'Paradise Regained',
  '111': 'A Long Long Way',
  '112': "The Campaign's Tale",
  '113': "On Another's Sorrow",
};

export function latinTitle(chapter: Pick<ChapterMeta, 'id' | 'category' | 'lang'>, english?: PackManifest): string | null {
  if (chapter.lang === 'en') return null;
  return (
    english?.chapters.find((item) => item.id === chapter.id)?.title ??
    (chapter.category === 'mainline' ? MAINLINE_LATIN[chapter.id] ?? null : null)
  );
}

const TEMPLATE_PALETTES: PosterPalette[] = [
  { bg: '#2c484b', ink: '#e6dfcc', hot: '#d2592b', era: '#6f9c99' },
  { bg: '#d8ceb5', ink: '#1d1b18', hot: '#c24a26', era: '#b9ad8c' },
  { bg: '#6b1f18', ink: '#ecdcbc', hot: '#e0a63f', era: '#b5483a' },
  { bg: '#26292d', ink: '#d9d5c8', hot: '#d2592b', era: '#8e959c' },
  { bg: '#b1873b', ink: '#1d1a14', hot: '#7a1712', era: '#c59d52' },
  { bg: '#3a4834', ink: '#e4dfc6', hot: '#d98a3a', era: '#8ba07b' },
  { bg: '#8898a0', ink: '#17191b', hot: '#b23c22', era: '#8fa3ab' },
  { bg: '#413048', ink: '#e7dcd0', hot: '#d9a441', era: '#927aa0' },
];

/** Stable per-volume number, so a volume keeps its poster between visits. */
export function volumeSeed(id: string): number {
  let hash = 2166136261;
  for (let index = 0; index < id.length; index += 1) {
    hash ^= id.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 0x5bd1e995);
  return (hash ^ (hash >>> 15)) >>> 0;
}

export function templatePalette(id: string): PosterPalette {
  return TEMPLATE_PALETTES[volumeSeed(id) % TEMPLATE_PALETTES.length];
}

export function eraColor(chapter: Pick<ChapterMeta, 'id' | 'category'>): string {
  return (chapter.category === 'mainline' && MAINLINE_ERA[chapter.id]) || templatePalette(chapter.id).era;
}
