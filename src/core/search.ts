import { getDb } from './db';
import type { Lang, SearchRecord } from './types';

export interface SearchHit {
  record: Omit<SearchRecord, 'text' | 'episodes'>;
  episodeId: string | null;
  episodeTitle: string | null;
  snippet: string;
  score: number;
  matchField: 'title' | 'episode' | 'content';
}

/** A search record with its lower-case text beside it, so that a further query need not make it again. */
export interface SearchEntry {
  record: SearchHit['record'];
  title: string;
  synopsis: string;
  text: string;
  textLower: string;
  episodes: Array<{ id: string; title: string; titleLower: string; text: string; textLower?: string }>;
}

function compactWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function makeSnippet(source: string, tokens: string[], rawQuery: string): string {
  const lower = source.toLowerCase();
  let matchIndex = lower.indexOf(rawQuery);
  if (matchIndex === -1) {
    for (const token of tokens) {
      matchIndex = lower.indexOf(token);
      if (matchIndex !== -1) break;
    }
  }
  if (matchIndex === -1) return compactWhitespace(source).slice(0, 150);
  const start = Math.max(0, matchIndex - 50);
  const end = Math.min(source.length, matchIndex + rawQuery.length + 100);
  return `${start > 0 ? '…' : ''}${compactWhitespace(source.slice(start, end))}${end < source.length ? '…' : ''}`;
}

/** Search records live in IndexedDB, so no network request is needed. */
export async function loadSearchEntries(lang: Lang): Promise<SearchEntry[]> {
  const db = await getDb();
  const records = await db.getAllFromIndex('search', 'by-lang', lang);
  return records.map(({ text, episodes, ...record }) => ({
    record,
    title: record.title.toLowerCase(),
    synopsis: record.synopsis.toLowerCase(),
    text,
    textLower: text.toLowerCase(),
    episodes: episodes.map((episode) => ({ ...episode, titleLower: episode.title.toLowerCase() })),
  }));
}

/** Search a language pack across chapter titles, episode titles and body text. */
export function searchEntries(entries: SearchEntry[], query: string): SearchHit[] {
  const rawQuery = query.trim().toLowerCase();
  if (!rawQuery) return [];
  const tokens = rawQuery.split(/\s+/).filter(Boolean);
  const hits: SearchHit[] = [];

  for (const entry of entries) {
    const titleMatch = tokens.every((token) => entry.title.includes(token));
    const contentMatch = tokens.every((token) => entry.textLower.includes(token));
    const synopsisMatch = tokens.every((token) => entry.synopsis.includes(token));
    if (!titleMatch && !contentMatch && !synopsisMatch) continue;

    let found: SearchEntry['episodes'][number] | null = null;
    let matchField: SearchHit['matchField'] = 'content';
    let score = contentMatch ? 12 : synopsisMatch ? 25 : 0;

    if (titleMatch) {
      score += 100;
      matchField = 'title';
    }
    for (const episode of entry.episodes) {
      if (tokens.every((token) => episode.titleLower.includes(token))) {
        if (!found || score < 80) {
          found = episode;
          matchField = titleMatch ? 'title' : 'episode';
          score = Math.max(score, titleMatch ? score : 55);
        }
        break;
      }
      if (found) continue;
      const text = (episode.textLower ??= episode.text.toLowerCase());
      if (tokens.every((token) => text.includes(token))) {
        found = episode;
        if (!titleMatch) score = Math.max(score, 20);
      }
    }

    hits.push({
      record: entry.record,
      episodeId: found?.id ?? null,
      episodeTitle: found?.title ?? null,
      snippet: makeSnippet(found?.text ?? (entry.record.synopsis || entry.text), tokens, rawQuery),
      score,
      matchField,
    });
  }

  return hits.sort((a, b) => b.score - a.score || a.record.title.localeCompare(b.record.title, 'zh-CN'));
}
